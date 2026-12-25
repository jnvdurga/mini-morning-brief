export type BriefStatus = 'OK' | 'NOT_ENOUGH_HISTORY' | 'DATA_UNAVAILABLE';
export type FlagLevel = 'CRITICAL' | 'CAUTION' | 'INFO';

export interface StockInfo {
  symbol: string;
  name: string;
  sector: string;
}

export interface MarketRecord {
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

export interface BriefFlag {
  type: 'LARGE_MOVE' | 'NOTABLE_MOVE' | 'VOLUME_SPIKE' | 'NEW_20_DAY_HIGH' | 'NEW_20_DAY_LOW';
  level: FlagLevel;
  label: string;
}

export interface BriefCard {
  symbol: string;
  name: string;
  sector: string;
  status: BriefStatus;
  dataDate: string;
  close: string | null;
  dayChangePercent: string | null;
  volumeRatio: string | null;
  previous20DayHigh: string | null;
  previous20DayLow: string | null;
  flags: BriefFlag[];
  summary: string;
}
