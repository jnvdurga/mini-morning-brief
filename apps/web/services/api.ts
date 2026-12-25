import { BriefResponse, Instrument } from '../types/brief';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  const body = await response.json().catch(() => ({ message: 'The API returned an invalid response' }));
  if (!response.ok) {
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(message || `Request failed (${response.status})`);
  }
  return body as T;
}

export const api = {
  instruments: (search = '') =>
    request<Instrument[]>(`/instruments${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  watchlist: () => request<Instrument[]>('/watchlist'),
  addWatchlist: (symbol: string) =>
    request<Instrument>('/watchlist', { method: 'POST', body: JSON.stringify({ symbol }) }),
  removeWatchlist: (symbol: string) =>
    request<{ message: string }>(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' }),
  brief: (date = '') =>
    request<BriefResponse>(`/brief${date ? `?date=${encodeURIComponent(date)}` : ''}`),
};
