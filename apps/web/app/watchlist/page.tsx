'use client';

import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Instrument } from '../../types/brief';

export default function WatchlistPage() {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [watchlist, setWatchlist] = useState<Instrument[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load(nextSearch = search) {
    setLoading(true);
    setError('');
    try {
      const [available, selected] = await Promise.all([
        api.instruments(nextSearch),
        api.watchlist(),
      ]);
      setInstruments(available);
      setWatchlist(selected);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load watchlist');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load('');
  }, []);

  async function add(symbol: string) {
    setMessage('');
    setError('');
    try {
      await api.addWatchlist(symbol);
      setMessage(`${symbol} added to the watchlist.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to add instrument');
    }
  }

  async function remove(symbol: string) {
    setMessage('');
    setError('');
    try {
      await api.removeWatchlist(symbol);
      setMessage(`${symbol} removed from the watchlist.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to remove instrument');
    }
  }

  const selectedSymbols = new Set(watchlist.map((instrument) => instrument.symbol));

  return (
    <main className="container" style={{ paddingBottom: 40 }}>
      <h1>Watchlist</h1>
      {error && <div className="feedback feedback-error" role="alert">{error}</div>}
      {message && <div className="feedback feedback-success" role="status">{message}</div>}

      <section className="panel" style={{ marginBottom: 16 }}>
        <label htmlFor="instrument-search" style={{ display: 'block', fontWeight: 800, marginBottom: 8 }}>Search instruments</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            id="instrument-search"
            className="field"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Symbol or company name"
          />
          <button className="button button-primary" onClick={() => void load(search)}>Search</button>
        </div>
      </section>

      <h2>Selected instruments</h2>
      {loading ? (
        <p>Loading watchlist...</p>
      ) : watchlist.length === 0 ? (
        <div className="panel">No instruments are currently selected.</div>
      ) : (
        <div className="grid">
          {watchlist.map((instrument) => (
            <article className="card card-neutral" key={instrument.symbol}>
              <strong>{instrument.symbol}</strong>
              <p>{instrument.name}</p>
              <p style={{ color: '#64727c' }}>{instrument.sector}</p>
              <button className="button button-danger" onClick={() => void remove(instrument.symbol)}>Remove</button>
            </article>
          ))}
        </div>
      )}

      <h2 style={{ marginTop: 28 }}>Available instruments</h2>
      {loading ? (
        <p>Loading instruments...</p>
      ) : instruments.length === 0 ? (
        <div className="panel">No instruments matched the search.</div>
      ) : (
        <div className="grid">
          {instruments.map((instrument) => (
            <article className="card card-neutral" key={instrument.symbol}>
              <strong>{instrument.symbol}</strong>
              <p>{instrument.name}</p>
              <p style={{ color: '#64727c' }}>{instrument.sector}</p>
              <button
                className="button button-primary"
                disabled={selectedSymbols.has(instrument.symbol)}
                onClick={() => void add(instrument.symbol)}
              >
                {selectedSymbols.has(instrument.symbol) ? 'Added' : 'Add'}
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
