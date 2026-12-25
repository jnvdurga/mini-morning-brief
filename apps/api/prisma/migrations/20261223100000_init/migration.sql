CREATE TABLE "Instrument" (
    "id" SERIAL NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sector" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Instrument_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MarketData" (
    "id" SERIAL NOT NULL,
    "instrumentId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "open" DECIMAL(18,4) NOT NULL,
    "high" DECIMAL(18,4) NOT NULL,
    "low" DECIMAL(18,4) NOT NULL,
    "close" DECIMAL(18,4) NOT NULL,
    "volume" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketData_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Watchlist" (
    "id" SERIAL NOT NULL,
    "instrumentId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Watchlist_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Instrument_symbol_key" ON "Instrument"("symbol");
CREATE INDEX "Instrument_name_idx" ON "Instrument"("name");
CREATE INDEX "MarketData_date_idx" ON "MarketData"("date");
CREATE INDEX "MarketData_instrumentId_date_idx" ON "MarketData"("instrumentId", "date");
CREATE UNIQUE INDEX "MarketData_instrumentId_date_key" ON "MarketData"("instrumentId", "date");
CREATE UNIQUE INDEX "Watchlist_instrumentId_key" ON "Watchlist"("instrumentId");

ALTER TABLE "MarketData" ADD CONSTRAINT "MarketData_instrumentId_fkey"
FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Watchlist" ADD CONSTRAINT "Watchlist_instrumentId_fkey"
FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
