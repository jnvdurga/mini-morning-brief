import Decimal from 'decimal.js';
import { BriefCard, BriefFlag, MarketRecord, StockInfo } from './brief.types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export class BriefEngine {
  calculate(stock: StockInfo, history: MarketRecord[], requestedDate: string): BriefCard {
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
    const currentIndex = sorted.findIndex((record) => record.date === requestedDate);

    if (currentIndex < 0) {
      return {
        symbol: stock.symbol,
        name: stock.name,
        sector: stock.sector,
        status: 'DATA_UNAVAILABLE',
        dataDate: requestedDate,
        close: null,
        dayChangePercent: null,
        volumeRatio: null,
        previous20DayHigh: null,
        previous20DayLow: null,
        flags: [],
        summary: `${stock.symbol} has no trading record on ${requestedDate}.`,
      };
    }

    const recordsThroughDate = sorted.slice(0, currentIndex + 1);
    if (recordsThroughDate.length < 21) {
      return {
        symbol: stock.symbol,
        name: stock.name,
        sector: stock.sector,
        status: 'NOT_ENOUGH_HISTORY',
        dataDate: requestedDate,
        close: null,
        dayChangePercent: null,
        volumeRatio: null,
        previous20DayHigh: null,
        previous20DayLow: null,
        flags: [],
        summary: `${stock.symbol} does not have 21 trading records through ${requestedDate}; insufficient history for a brief.`,
      };
    }

    const current = recordsThroughDate[currentIndex];
    const previous = recordsThroughDate[currentIndex - 1];
    const previous20 = recordsThroughDate.slice(currentIndex - 20, currentIndex);
    const close = new Decimal(current.close);
    const previousClose = new Decimal(previous.close);
    const dayChange = previousClose.isZero()
      ? null
      : close.minus(previousClose).dividedBy(previousClose).times(100);
    const averageVolume = previous20.reduce((sum, record) => sum.plus(record.volume), new Decimal(0))
      .dividedBy(previous20.length);
    const volume = new Decimal(current.volume);
    const volumeRatio = averageVolume.isZero() ? null : volume.dividedBy(averageVolume);
    const previous20High = previous20.reduce(
      (highest, record) => Decimal.max(highest, record.close),
      new Decimal(previous20[0].close),
    );
    const previous20Low = previous20.reduce(
      (lowest, record) => Decimal.min(lowest, record.close),
      new Decimal(previous20[0].close),
    );

    const flags: BriefFlag[] = [];
    if (dayChange) {
      const absoluteChange = dayChange.abs();
      if (absoluteChange.greaterThanOrEqualTo(5)) {
        flags.push({ type: 'LARGE_MOVE', level: 'CRITICAL', label: 'Large move' });
      } else if (absoluteChange.greaterThanOrEqualTo(2)) {
        flags.push({ type: 'NOTABLE_MOVE', level: 'CAUTION', label: 'Notable move' });
      }
    }
    if (volumeRatio?.greaterThanOrEqualTo(2)) {
      flags.push({ type: 'VOLUME_SPIKE', level: 'CAUTION', label: 'Volume spike' });
    }
    if (close.greaterThan(previous20High)) {
      flags.push({ type: 'NEW_20_DAY_HIGH', level: 'INFO', label: 'New 20-day high' });
    }
    if (close.lessThan(previous20Low)) {
      flags.push({ type: 'NEW_20_DAY_LOW', level: 'INFO', label: 'New 20-day low' });
    }

    const summary = this.buildSummary(stock.symbol, close, dayChange, volumeRatio);
    return {
      symbol: stock.symbol,
      name: stock.name,
      sector: stock.sector,
      status: 'OK',
      dataDate: requestedDate,
      close: close.toFixed(2),
      dayChangePercent: dayChange ? dayChange.toFixed(2) : null,
      volumeRatio: volumeRatio ? volumeRatio.toFixed(1) : null,
      previous20DayHigh: previous20High.toFixed(2),
      previous20DayLow: previous20Low.toFixed(2),
      flags,
      summary,
    };
  }

  private buildSummary(
    symbol: string,
    close: Decimal,
    dayChange: Decimal | null,
    volumeRatio: Decimal | null,
  ): string {
    if (!dayChange || !volumeRatio) {
      return `${symbol} closed at ₹${close.toFixed(2)}.`;
    }
    if (dayChange.isZero()) {
      return `${symbol} closed at ₹${close.toFixed(2)}, unchanged, on ${volumeRatio.toFixed(1)} times its 20-day average volume.`;
    }
    const direction = dayChange.isNegative() ? 'down' : 'up';
    const change = dayChange.abs().toFixed(2);
    return `${symbol} closed at ₹${close.toFixed(2)}, ${direction} ${change}%, on ${volumeRatio.toFixed(1)} times its 20-day average volume.`;
  }

  sortCards(cards: BriefCard[]): BriefCard[] {
    const rank = (card: BriefCard): number => {
      if (card.flags.some((flag) => flag.level === 'CRITICAL')) return 0;
      if (card.flags.some((flag) => flag.level === 'CAUTION')) return 1;
      if (card.flags.some((flag) => flag.level === 'INFO')) return 2;
      return 3;
    };

    return [...cards].sort((a, b) => {
      const rankDifference = rank(a) - rank(b);
      if (rankDifference !== 0) return rankDifference;
      const changeA = a.dayChangePercent ? new Decimal(a.dayChangePercent).abs() : new Decimal(0);
      const changeB = b.dayChangePercent ? new Decimal(b.dayChangePercent).abs() : new Decimal(0);
      if (!changeA.equals(changeB)) return changeB.comparedTo(changeA);
      return a.symbol.localeCompare(b.symbol);
    });
  }
}
