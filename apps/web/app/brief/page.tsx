'use client';

import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { BriefCard } from '../../types/brief';

function formatDate(date: string | null): string {
  if (!date) return 'No data available';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

function cardClass(card: BriefCard): string {
  if (card.flags.some((flag) => flag.level === 'CRITICAL')) return 'card card-critical';
  if (card.flags.some((flag) => flag.level === 'CAUTION')) return 'card card-caution';
  if (card.flags.some((flag) => flag.level === 'INFO')) return 'card card-info';
  return 'card card-neutral';
}

export default function BriefPage() {
  const [cards, setCards] = useState<BriefCard[]>([]);
  const [dataDate, setDataDate] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(date = '') {
    setLoading(true);
    setError('');
    try {
      const response = await api.brief(date);
      setCards(response.cards);
      setDataDate(response.dataDate);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load morning brief');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main className="container" style={{ paddingBottom: 40 }}>
      <h1>Morning Brief</h1>
      <div className="panel" style={{ marginBottom: 16, display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px' }}>
          <label htmlFor="brief-date" style={{ display: 'block', fontWeight: 800, marginBottom: 8 }}>Requested date</label>
          <input id="brief-date" className="field" type="date" value={dateInput} onChange={(event) => setDateInput(event.target.value)} />
        </div>
        <button className="button button-primary" onClick={() => void load(dateInput)}>View date</button>
        {dateInput && <button className="nav-link" onClick={() => { setDateInput(''); void load(); }}>Latest</button>}
      </div>
      <p style={{ color: '#52626f' }}>Data as of <strong>{formatDate(dataDate)}</strong></p>
      {error && <div className="feedback feedback-error" role="alert">{error}</div>}
      {loading ? (
        <p>Loading morning brief...</p>
      ) : cards.length === 0 ? (
        <div className="panel">No watchlist stocks are selected. Add instruments to your watchlist to see the brief.</div>
      ) : (
        <div className="grid">
          {cards.map((card) => (
            <article className={cardClass(card)} key={card.symbol}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><strong>{card.symbol}</strong><div style={{ color: '#64727c', marginTop: 3 }}>{card.name}</div></div>
                <span style={{ color: '#64727c' }}>{card.sector}</span>
              </div>
              {card.status !== 'OK' ? (
                <div className="feedback" style={{ background: '#edf3f5', color: '#52626f', marginBottom: 0 }}>{card.summary}</div>
              ) : (
                <>
                  <div style={{ margin: '14px 0' }}>
                    {card.flags.length === 0 ? (
                      <span className="flag" style={{ background: '#edf1f3', color: '#52626f' }}>No flags</span>
                    ) : card.flags.map((flag) => (
                      <span key={flag.type} className={`flag flag-${flag.level.toLowerCase()}`}>{flag.level}: {flag.label}</span>
                    ))}
                  </div>
                  <div className="metric"><span>Closing price</span><strong>₹{card.close}</strong></div>
                  <div className="metric"><span>Day change</span><strong>{card.dayChangePercent}%</strong></div>
                  <div className="metric"><span>Volume ratio</span><strong>{card.volumeRatio}x</strong></div>
                  <div className="metric"><span>20-day high</span><strong>₹{card.previous20DayHigh}</strong></div>
                  <div className="metric"><span>20-day low</span><strong>₹{card.previous20DayLow}</strong></div>
                  <p style={{ lineHeight: 1.55 }}>{card.summary}</p>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
