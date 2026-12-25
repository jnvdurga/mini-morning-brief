export interface Instrument {
  id: number;
  symbol: string;
  name: string;
  sector: string;
}

export interface BriefFlag {
  type: string;
  level: 'CRITICAL' | 'CAUTION' | 'INFO';
  label: string;
}

export interface BriefCard {
  symbol: string;
  name: string;
  sector: string;
  status: 'OK' | 'NOT_ENOUGH_HISTORY' | 'DATA_UNAVAILABLE';
  dataDate: string;
  close: string | null;
  dayChangePercent: string | null;
  volumeRatio: string | null;
  previous20DayHigh: string | null;
  previous20DayLow: string | null;
  flags: BriefFlag[];
  summary: string;
}

export interface BriefResponse {
  dataDate: string | null;
  cards: BriefCard[];
}
