# Mini Morning Brief

Mini Morning Brief is a full-stack watchlist and factual market-brief application built for the Founding Engineer assessment. It uses only the provided historical CSV data and deterministic calculations. It does not use AI, external market APIs, predictions, or recommendations.

## Technology stack

- Next.js, React, TypeScript, Tailwind CSS
- NestJS, TypeScript, Prisma
- PostgreSQL
- Python 3, `csv`, `psycopg`
- Docker and Docker Compose
- Jest

## Architecture

```text
mini-morning-brief/
  apps/
    api/          NestJS, Prisma, brief engine
    web/          Next.js dashboard
  scripts/        Idempotent Python CSV importer
  data/           Provided market CSV
  docker-compose.yml
```

The Brief Engine is independent of NestJS controllers. It accepts stock information and historical records, performs decimal-safe calculations with `decimal.js`, and returns facts, status, flags, and a deterministic summary.

## Database schema

### Instrument

`id`, unique `symbol`, `name`, `sector`, `createdAt`, `updatedAt`.

### MarketData

`instrumentId`, `date`, `open`, `high`, `low`, `close`, `volume`, `createdAt`. It has a unique `(instrumentId, date)` constraint, a date index, and an instrument/date index. Financial columns use `DECIMAL(18,4)` and volume is `BIGINT`.

### Watchlist

`instrumentId` is unique, with a foreign key to `Instrument`.

Prisma migrations are the only mechanism for creating database tables.

## Local setup

Prerequisites: Node.js 20+, Python 3, npm, and Docker Desktop.

```powershell
cd C:\Users\HP\Desktop\Assignment\mini-morning-brief
Copy-Item .env.example .env
npm install
python -m pip install -r scripts/requirements.txt
docker compose up --build
```

In another terminal, migrate and import:

```powershell
cd C:\Users\HP\Desktop\Assignment\mini-morning-brief
$env:DATABASE_URL="postgresql://brief:brief@localhost:5432/morning_brief?schema=public"
$env:CSV_FILE_PATH="data/market-data.csv"
npm run prisma:deploy
npm run import
```

For local development without Docker:

```powershell
npm run dev
```

The frontend is at `http://localhost:3000`; the API is at `http://localhost:3001`.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `API_PORT` | NestJS listening port |
| `NEXT_PUBLIC_API_URL` | Browser-visible API base URL |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `CSV_FILE_PATH` | Import CSV path |

Do not expose `DATABASE_URL` to the frontend or commit real secrets.

## Migrations

```powershell
npm run prisma:generate
npm run prisma:migrate
npm run prisma:deploy
```

The Compose API image runs `prisma migrate deploy` before starting.

## CSV import

The actual provided Google Sheets CSV is stored at `data/market-data.csv`. It was downloaded with:

```text
https://docs.google.com/spreadsheets/d/17tg5B1KewKy6khCKqIcUc-s8dcbr5ugDN1pW_F8msoY/export?format=csv
```

Import manually:

```powershell
$env:DATABASE_URL="postgresql://..."
$env:CSV_FILE_PATH="data/market-data.csv"
python scripts/import_market_data.py
```

Bad-row policy:

- Missing or invalid fields, invalid dates, non-positive prices, invalid OHLC relationships, and negative/non-integer volumes are skipped and logged.
- Identical `(symbol, date)` duplicate rows are collapsed.
- Conflicting `(symbol, date)` rows are rejected as an ambiguous key.
- Existing instruments retain their historical database values.
- Existing market records are skipped through `ON CONFLICT DO NOTHING`; they are never overwritten.
- Repeated imports do not create duplicate instruments or market records.
- The script reports CSV totals, accepted keys, invalid rows, duplicate handling, newly inserted instruments and market records, and existing market records skipped. It exits non-zero if the import fails.

The importer reads `apps/api/.env` as a local fallback; a `DATABASE_URL` already set in the process environment takes precedence. Prisma-only URL options such as `schema`, `connection_limit`, and `pool_timeout` are removed for psycopg. TLS options psycopg cannot honor are rejected rather than silently ignored. The importer never prints the connection URL or credentials.

## API

### `GET /health`

`{"status":"ok"}`

### `GET /instruments?search=...`

Returns available instruments. Search is an optional case-insensitive symbol/name substring match.

### `GET /watchlist`

Returns globally selected instruments sorted by symbol.

### `POST /watchlist`

```json
{"symbol":"ALPHAENG"}
```

Returns `409 Conflict` for duplicates, `404 Not Found` for unknown symbols, and `400 Bad Request` for invalid input.

### `DELETE /watchlist/:symbol`

Returns `404 Not Found` if the instrument or watchlist entry does not exist.

### `GET /brief?date=YYYY-MM-DD`

Returns:

```json
{
  "dataDate": "2026-12-17",
  "cards": [{
    "symbol": "ALPHAENG",
    "status": "OK",
    "close": "1412.71",
    "dayChangePercent": "7.62",
    "volumeRatio": "2.5",
    "previous20DayHigh": "1334.59",
    "previous20DayLow": "1173.47",
    "flags": [],
    "summary": "ALPHAENG closed at ₹1412.71..."
  }]
}
```

The date is strictly validated. Without a date, the latest available market date is used. A date with no global market record returns `404`.

Errors use:

```json
{
  "statusCode": 404,
  "message": "No market data is available on YYYY-MM-DD",
  "path": "/brief",
  "timestamp": "..."
}
```

## Brief calculations

A calculation requires the requested date plus 20 earlier available trading records (21 records total). Previous records are stock-specific and exclude the requested date.

- Day change: `(close_today - close_previous) / close_previous * 100`
- Volume ratio: `volume_today / average_volume(previous 20)`
- Previous 20-day high/low: maximum/minimum close among the previous 20 records

`NOT_ENOUGH_HISTORY` is returned with no flags if fewer than 21 records exist through the requested date. `DATA_UNAVAILABLE` is returned if the stock has no record on the requested date. Financial values use decimal arithmetic.

## Flags

| Flag | Level | Rule |
|---|---|---|
| Large move | CRITICAL | Absolute day change >= 5% |
| Notable move | CAUTION | Absolute day change >= 2% and < 5% |
| Volume spike | CAUTION | Volume ratio >= 2.0 |
| New 20-day high | INFO | Close > previous 20-day high |
| New 20-day low | INFO | Close < previous 20-day low |

Cards are ordered by highest flag priority: CRITICAL, CAUTION, INFO, then no flags. Within a priority, absolute day change is descending, then symbol ascending.

## Testing

```powershell
npm test
npm run build
```

The Jest suite covers day change, volume ratio, 20-day extrema, thresholds, multiple/no flags, insufficient history, missing records, and card sorting.

## Docker

```powershell
docker compose up --build
docker compose down
docker compose down -v
```

The Compose stack provides PostgreSQL, API, frontend, health checks, dependencies, and a persistent volume. On first startup, run migrations and import the CSV as shown above.

## Deployment

### PostgreSQL on Neon

1. Create a Neon PostgreSQL database.
2. Copy the pooled or direct connection string.
3. Set it as `DATABASE_URL`.

### API on Render

1. Create a Render Web Service from this repository.
2. Set root directory to `apps/api`.
3. Set build command: `npm install && npx prisma generate && npm run build`.
4. Set start command: `npx prisma migrate deploy && node dist/main`.
5. Set `DATABASE_URL`, `API_PORT=3001`, and `CORS_ORIGINS=https://<vercel-domain>`.
6. Configure `/health` as the health check path.

### Frontend on Vercel

1. Import the monorepo and set root directory to `apps/web`.
2. Set `NEXT_PUBLIC_API_URL=https://<render-api-host>`.
3. Deploy.
4. Add the resulting Vercel domain to Render `CORS_ORIGINS`.

In this deployment layout, Vercel hosts the frontend and the NestJS API runs separately. Configure `DATABASE_URL` on the API host, not just in the Vercel frontend project. To seed that API's database, run the importer with the exact same database URL supplied to the API.

The import script can run against the Neon/production database:

```powershell
$env:DATABASE_URL="<production URL>"
$env:CSV_FILE_PATH="data/market-data.csv"
npm run prisma:deploy -w apps/api
python scripts/import_market_data.py
```

Apply the migrations before importing. The importer inserts missing instrument and market-data keys and skips existing `(symbol)` and `(instrumentId, date)` keys without overwriting them. It does not prove that its target is the database used by a deployed API; compare the configured URLs through your hosting providers' secret-safe settings and verify records there.

## Design decisions

- One global watchlist is used because authentication is outside scope.
- Requested dates use UTC calendar dates and strict ISO validation.
- If a requested date has no market record globally, the API returns a clear `404`; if only a watched stock lacks that record, it remains a per-card `DATA_UNAVAILABLE`.
- Conflicting CSV symbol/date keys are rejected rather than selecting a row arbitrarily.
- Card values and summaries are deterministic; no recommendations are generated.

## Known limitations

- Docker verification could not run in the current environment because the Docker Desktop Linux engine was unavailable.
- The API and database have not been deployed or verified against hosted Neon/Render/Vercel.
- No authentication or multi-user watchlists are implemented.

## Possible improvements

- Add API integration tests and database test containers.
- Add importer unit tests for row validation and conflict handling.
- Add CI workflows for test/build/lint and migration checks.
- Add optional charting or a persisted data refresh schedule, if future requirements justify it.

## Estimated development time

**Placeholder: ____ hours**
