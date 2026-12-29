import csv
import logging
import os
import sys

from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import TypedDict
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import psycopg
from dotenv import load_dotenv


REQUIRED_COLUMNS = ["date", "symbol", "name", "sector", "open", "high", "low", "close", "volume"]
PRISMA_ONLY_QUERY_PARAMETERS = {
    "connection_limit",
    "pgbouncer",
    "pool_timeout",
    "schema",
    "socket_timeout",
}
UNSUPPORTED_PRISMA_TLS_PARAMETERS = {"sslaccept", "sslidentity", "sslpassword"}
logger = logging.getLogger("market-data-import")


class MarketRecord(TypedDict):
    date: date
    symbol: str
    name: str
    sector: str
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int


@dataclass
class ImportStats:
    total_csv_rows: int = 0
    accepted_unique_records: int = 0
    invalid_rows: int = 0
    identical_duplicates_skipped: int = 0
    conflicting_duplicate_keys_rejected: int = 0
    newly_inserted_instruments: int = 0
    newly_inserted_market_records: int = 0
    existing_market_records_skipped: int = 0


def get_psycopg_database_url(database_url: str) -> str:
    try:
        parts = urlsplit(database_url.strip())
        hostname = parts.hostname
        parts.port
    except ValueError as exc:
        raise ValueError("DATABASE_URL is malformed") from exc

    if parts.scheme not in {"postgres", "postgresql"}:
        raise ValueError("DATABASE_URL must use the postgres or postgresql scheme")
    if not hostname or parts.path in {"", "/"}:
        raise ValueError("DATABASE_URL must include a database host and name")
    if parts.fragment:
        raise ValueError("DATABASE_URL must not contain a fragment")

    query_parameters = parse_qsl(parts.query, keep_blank_values=True)
    unsupported_tls_parameters = {
        key.lower()
        for key, _ in query_parameters
        if key.lower() in UNSUPPORTED_PRISMA_TLS_PARAMETERS
    }
    if unsupported_tls_parameters:
        raise ValueError(
            "DATABASE_URL uses Prisma TLS parameters psycopg cannot honor; "
            "configure libpq options such as sslmode, sslcert, sslkey, or sslrootcert"
        )

    query_params = [
        (key, value)
        for key, value in query_parameters
        if key.lower() not in PRISMA_ONLY_QUERY_PARAMETERS
    ]

    return urlunsplit((
        parts.scheme,
        parts.netloc,
        parts.path,
        urlencode(query_params),
        parts.fragment,
    ))


def parse_decimal(value: str | None, field: str) -> Decimal:
    if value is None or not value.strip():
        raise ValueError(f"missing {field}")
    try:
        result = Decimal(value.strip())
    except InvalidOperation as exc:
        raise ValueError(f"invalid {field}: {value}") from exc
    if not result.is_finite():
        raise ValueError(f"invalid {field}: {value}")
    return result


def normalize_symbol(value: str | None) -> str:
    if not value:
        raise ValueError("missing symbol")
    return value.strip().upper()


def validate_row(row: dict[str, str | None]) -> MarketRecord:
    if not row.get("date") or not row["date"].strip():
        raise ValueError("missing date")
    try:
        parsed_date = date.fromisoformat(row["date"].strip())
    except ValueError as exc:
        raise ValueError(f"invalid date: {row.get('date')}") from exc

    symbol = normalize_symbol(row.get("symbol", ""))
    name = (row.get("name") or "").strip()
    sector = (row.get("sector") or "").strip()
    if not name:
        raise ValueError("missing name")
    if not sector:
        raise ValueError("missing sector")

    opening = parse_decimal(row.get("open"), "open")
    high = parse_decimal(row.get("high"), "high")
    low = parse_decimal(row.get("low"), "low")
    close = parse_decimal(row.get("close"), "close")
    if any(value <= 0 for value in (opening, high, low, close)):
        raise ValueError("prices must be positive")
    if high < low:
        raise ValueError("high must be greater than or equal to low")
    if high < opening or high < close:
        raise ValueError("high must be greater than or equal to open and close")
    if low > opening or low > close:
        raise ValueError("low must be less than or equal to open and close")

    volume_text = (row.get("volume") or "").strip()
    if not volume_text:
        raise ValueError("missing volume")
    try:
        volume_decimal = Decimal(volume_text)
        volume = int(volume_decimal)
    except (InvalidOperation, ValueError, OverflowError) as exc:
        raise ValueError(f"invalid volume: {volume_text}") from exc
    if Decimal(volume_text) != Decimal(volume) or volume < 0:
        raise ValueError("volume must be a non-negative integer")

    return {
        "date": parsed_date,
        "symbol": symbol,
        "name": name,
        "sector": sector,
        "open": opening,
        "high": high,
        "low": low,
        "close": close,
        "volume": volume,
    }


def record_signature(record: MarketRecord) -> tuple:
    return (
        record["name"], record["sector"], record["open"], record["high"],
        record["low"], record["close"], record["volume"],
    )


def read_csv(path: Path) -> tuple[dict[tuple[str, date], MarketRecord], ImportStats]:
    accepted: dict[tuple[str, date], MarketRecord] = {}
    conflicts: set[tuple[str, date]] = set()
    stats = ImportStats()

    with path.open("r", newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames is None:
            raise RuntimeError("CSV has no header")
        missing = [column for column in REQUIRED_COLUMNS if column not in reader.fieldnames]
        if missing:
            raise RuntimeError(f"missing required columns: {', '.join(missing)}")

        seen_signature: dict[tuple[str, date], tuple] = {}
        for row_number, row in enumerate(reader, start=2):
            stats.total_csv_rows += 1
            try:
                record = validate_row(row)
            except ValueError as exc:
                stats.invalid_rows += 1
                logger.warning("Skipping row %d: %s", row_number, exc)
                continue

            key = (record["symbol"], record["date"])
            signature = record_signature(record)
            if key in conflicts:
                continue
            if key not in seen_signature:
                seen_signature[key] = signature
                accepted[key] = record
            elif seen_signature[key] != signature:
                conflicts.add(key)
                accepted.pop(key, None)
                stats.conflicting_duplicate_keys_rejected += 1
                logger.warning("Rejecting conflicting symbol/date key %s/%s", record["symbol"], record["date"])
            else:
                stats.identical_duplicates_skipped += 1
                logger.info("Ignoring identical duplicate %s/%s", record["symbol"], record["date"])
    stats.accepted_unique_records = len(accepted)
    return accepted, stats


def get_instrument_id(
    cursor: psycopg.Cursor,
    symbol: str,
    record: MarketRecord,
) -> tuple[int, bool]:
    cursor.execute(
        'INSERT INTO "Instrument" ("symbol", "name", "sector", "updatedAt") '
        'VALUES (%s, %s, %s, CURRENT_TIMESTAMP) '
        'ON CONFLICT ("symbol") DO NOTHING '
        'RETURNING "id"',
        (symbol, record["name"], record["sector"]),
    )
    result = cursor.fetchone()
    if result is not None:
        return int(result[0]), True

    cursor.execute('SELECT "id" FROM "Instrument" WHERE "symbol" = %s', (symbol,))
    result = cursor.fetchone()
    if result is None:
        raise RuntimeError(f"instrument was not found after insert attempt: {symbol}")
    return int(result[0]), False


def import_records(
    database_url: str,
    records: dict[tuple[str, date], MarketRecord],
) -> tuple[int, int, int]:
    instrument_ids: dict[str, int] = {}
    newly_inserted_instruments = 0
    newly_inserted_market_records = 0
    existing_market_records_skipped = 0

    psycopg_database_url = get_psycopg_database_url(database_url)
    with psycopg.connect(psycopg_database_url) as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                for (symbol, _), record in records.items():
                    if symbol not in instrument_ids:
                        instrument_id, inserted = get_instrument_id(cursor, symbol, record)
                        instrument_ids[symbol] = instrument_id
                        if inserted:
                            newly_inserted_instruments += 1

                for (_, record_date), record in records.items():
                    instrument_id = instrument_ids[record["symbol"]]
                    cursor.execute(
                        'INSERT INTO "MarketData" '
                        '("instrumentId", "date", "open", "high", "low", "close", "volume") '
                        'VALUES (%s, %s, %s, %s, %s, %s, %s) '
                        'ON CONFLICT ("instrumentId", "date") DO NOTHING '
                        'RETURNING "id"',
                        (
                            instrument_id,
                            record_date,
                            record["open"],
                            record["high"],
                            record["low"],
                            record["close"],
                            record["volume"],
                        ),
                    )
                    if cursor.fetchone() is not None:
                        newly_inserted_market_records += 1
                    else:
                        existing_market_records_skipped += 1

    return (
        newly_inserted_instruments,
        newly_inserted_market_records,
        existing_market_records_skipped,
    )


PROJECT_ROOT = Path(__file__).resolve().parent.parent

def load_database_url() -> str:
    load_dotenv(PROJECT_ROOT / "apps" / "api" / ".env", override=False)
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise ValueError(
            "DATABASE_URL is required; set it in the environment or apps/api/.env"
        )
    get_psycopg_database_url(database_url)
    return database_url


def resolve_csv_path(csv_file_path: str) -> Path:
    path = Path(csv_file_path).expanduser()
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    return path.resolve()


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    try:
        database_url = load_database_url()
    except ValueError as exc:
        logger.error("Database configuration error: %s", exc)
        return 2

    csv_path = resolve_csv_path(os.getenv("CSV_FILE_PATH", "data/market-data.csv"))
    if not csv_path.is_file():
        logger.error("CSV file not found: %s", csv_path)
        return 2

    try:
        records, stats = read_csv(csv_path)
        (
            stats.newly_inserted_instruments,
            stats.newly_inserted_market_records,
            stats.existing_market_records_skipped,
        ) = import_records(database_url, records)
    except psycopg.Error as exc:
        logger.error(
            "Database import failed (%s); check DATABASE_URL, database access, "
            "and whether the Prisma migrations have been applied",
            type(exc).__name__,
        )
        return 1
    except (OSError, RuntimeError, ValueError) as exc:
        logger.error("Import failed: %s", exc)
        return 1
    except Exception as exc:
        logger.error("Import failed (%s)", type(exc).__name__)
        return 1

    logger.info(
        "Import report: total_csv_rows=%d accepted_unique_records=%d invalid_rows=%d "
        "identical_duplicates_skipped=%d conflicting_duplicate_keys_rejected=%d "
        "newly_inserted_instruments=%d newly_inserted_market_records=%d "
        "existing_market_records_skipped=%d",
        stats.total_csv_rows,
        stats.accepted_unique_records,
        stats.invalid_rows,
        stats.identical_duplicates_skipped,
        stats.conflicting_duplicate_keys_rejected,
        stats.newly_inserted_instruments,
        stats.newly_inserted_market_records,
        stats.existing_market_records_skipped,
    )
    print(
        f"total_csv_rows={stats.total_csv_rows} "
        f"accepted_unique_records={stats.accepted_unique_records} "
        f"invalid_rows={stats.invalid_rows} "
        f"identical_duplicates_skipped={stats.identical_duplicates_skipped} "
        f"conflicting_duplicate_keys_rejected={stats.conflicting_duplicate_keys_rejected} "
        f"newly_inserted_instruments={stats.newly_inserted_instruments} "
        f"newly_inserted_market_records={stats.newly_inserted_market_records} "
        f"existing_market_records_skipped={stats.existing_market_records_skipped}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
