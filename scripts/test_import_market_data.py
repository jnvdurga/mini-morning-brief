import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from import_market_data import get_psycopg_database_url, load_database_url


class DatabaseUrlTests(unittest.TestCase):
    def test_removes_prisma_pool_options_and_preserves_libpq_options(self) -> None:
        database_url = (
            "postgresql://db.example:5432/postgres"
            "?schema=public&connection_limit=5&pool_timeout=10"
            "&pgbouncer=true&sslmode=require"
        )

        converted = get_psycopg_database_url(database_url)
        parsed = urlsplit(converted)

        self.assertEqual(parsed.hostname, "db.example")
        self.assertEqual(parsed.path, "/postgres")
        self.assertEqual(
            parse_qs(parsed.query),
            {"sslmode": ["require"]},
        )

    def test_rejects_missing_host_or_database(self) -> None:
        for database_url in (
            "postgresql:///postgres",
            "postgresql://db.example/",
            "https://db.example/postgres",
        ):
            with self.subTest(database_url=database_url):
                with self.assertRaises(ValueError):
                    get_psycopg_database_url(database_url)

    def test_rejects_prisma_tls_options_that_cannot_be_translated(self) -> None:
        with self.assertRaisesRegex(ValueError, "TLS parameters"):
            get_psycopg_database_url(
                "postgresql://db.example/postgres?sslaccept=strict"
            )

    def test_process_environment_database_url_takes_precedence(self) -> None:
        database_url = "postgresql://db.example/postgres"
        with patch.dict("os.environ", {"DATABASE_URL": database_url}):
            self.assertEqual(load_database_url(), database_url)


if __name__ == "__main__":
    unittest.main()
