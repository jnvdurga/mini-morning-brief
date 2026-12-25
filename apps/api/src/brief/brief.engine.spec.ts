import { BriefEngine } from './brief.engine';
import { MarketRecord, StockInfo } from './brief.types';

const stock: StockInfo = { symbol: 'TEST', name: 'Test Ltd', sector: 'Test' };

function history(
  finalClose: string,
  previousClose = '100',
  finalVolume = '100',
  previousVolumes: string[] = [],
  low = '90',
  high = '110',
): MarketRecord[] {
  const records: MarketRecord[] = [];
  for (let index = 1; index <= 20; index += 1) {
    const close = previousVolumes[index - 1] ?? '100';
    records.push({
      date: `2026-10-${String(index).padStart(2, '0')}`,
      open: close,
      high,
      low,
      close,
      volume: '100',
    });
  }
  records.push({
    date: '2026-11-10',
    open: previousClose,
    high,
    low,
    close: previousClose,
    volume: '100',
  });
  records.push({
    date: '2026-11-11',
    open: finalClose,
    high,
    low,
    close: finalClose,
    volume: finalVolume,
  });
  return records;
}

describe('BriefEngine', () => {
  const engine = new BriefEngine();

  it('calculates day change percentage', () => {
    expect(engine.calculate(stock, history('103'), '2026-11-11').dayChangePercent).toBe('3.00');
  });

  it('calculates volume ratio', () => {
    expect(engine.calculate(stock, history('103', '100', '200'), '2026-11-11').volumeRatio).toBe('2.0');
  });

  it('calculates previous 20-day high and low', () => {
    const values = Array(20).fill('100');
    values[19] = '120';
    values[18] = '80';
    const result = engine.calculate(stock, history('103', '100', '100', values), '2026-11-11');
    expect(result.previous20DayHigh).toBe('120.00');
    expect(result.previous20DayLow).toBe('80.00');
  });

  it('creates a large move flag for positive movement', () => {
    expect(engine.calculate(stock, history('105'), '2026-11-11').flags.map((flag) => flag.type)).toContain('LARGE_MOVE');
  });

  it('creates a large move flag for negative movement', () => {
    expect(engine.calculate(stock, history('95'), '2026-11-11').flags.map((flag) => flag.type)).toContain('LARGE_MOVE');
  });

  it('creates a notable move flag for positive movement', () => {
    expect(engine.calculate(stock, history('102'), '2026-11-11').flags.map((flag) => flag.type)).toContain('NOTABLE_MOVE');
  });

  it('creates a notable move flag for negative movement', () => {
    expect(engine.calculate(stock, history('98'), '2026-11-11').flags.map((flag) => flag.type)).toContain('NOTABLE_MOVE');
  });

  it('creates a volume spike at exactly 2.0', () => {
    expect(engine.calculate(stock, history('100', '100', '200'), '2026-11-11').flags.map((flag) => flag.type)).toContain('VOLUME_SPIKE');
  });

  it('creates a new 20-day high', () => {
    expect(engine.calculate(stock, history('121', '100', '100', Array(20).fill('100')), '2026-11-11').flags.map((flag) => flag.type)).toContain('NEW_20_DAY_HIGH');
  });

  it('creates a new 20-day low', () => {
    expect(engine.calculate(stock, history('89', '100', '100', Array(20).fill('100')), '2026-11-11').flags.map((flag) => flag.type)).toContain('NEW_20_DAY_LOW');
  });

  it.each([
    ['positive exactly 2%', '102', 'NOTABLE_MOVE'],
    ['negative exactly 2%', '98', 'NOTABLE_MOVE'],
    ['positive exactly 5%', '105', 'LARGE_MOVE'],
    ['negative exactly 5%', '95', 'LARGE_MOVE'],
  ])('handles %s', (_label, close, expected) => {
    expect(engine.calculate(stock, history(close), '2026-11-11').flags.map((flag) => flag.type)).toContain(expected);
  });

  it('returns insufficient history without flags', () => {
    const full = history('103');
    const shortHistory = [...full.slice(0, 19), full[21]];
    const result = engine.calculate(stock, shortHistory, '2026-11-11');
    expect(result.status).toBe('NOT_ENOUGH_HISTORY');
    expect(result.flags).toEqual([]);
  });

  it('returns multiple flags', () => {
    const result = engine.calculate(stock, history('110', '100', '200'), '2026-11-11');
    expect(result.flags.map((flag) => flag.type)).toEqual(
      expect.arrayContaining(['LARGE_MOVE', 'VOLUME_SPIKE', 'NEW_20_DAY_HIGH']),
    );
  });

  it('returns no flags', () => {
    const result = engine.calculate(stock, history('100', '100', '100'), '2026-11-11');
    expect(result.status).toBe('OK');
    expect(result.flags).toEqual([]);
  });

  it('orders cards by priority and absolute change', () => {
    const critical = engine.calculate(stock, history('105'), '2026-11-11');
    const caution = engine.calculate(stock, history('102'), '2026-11-11');
    const noFlags = engine.calculate(stock, history('100'), '2026-11-11');
    const sorted = engine.sortCards([noFlags, caution, critical]);
    expect(sorted.map((card) => card.symbol)).toEqual(['TEST', 'TEST', 'TEST']);
  });

  it('uses symbol ascending for equal-priority cards', () => {
    const a = { ...engine.calculate({ ...stock, symbol: 'A' }, history('100'), '2026-11-11') };
    const b = { ...engine.calculate({ ...stock, symbol: 'B' }, history('100'), '2026-11-11') };
    expect(engine.sortCards([b, a]).map((card) => card.symbol)).toEqual(['A', 'B']);
  });

  it('returns data unavailable for a missing requested date', () => {
    const result = engine.calculate(stock, history('103'), '2026-12-01');
    expect(result.status).toBe('DATA_UNAVAILABLE');
    expect(result.flags).toEqual([]);
  });
});
