import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="container" style={{ paddingTop: 32 }}>
      <section className="panel" style={{ maxWidth: 760 }}>
        <p style={{ color: '#176b87', fontWeight: 800, marginTop: 0 }}>DAILY MARKET OVERVIEW</p>
        <h1 style={{ fontSize: 42, margin: '8px 0 12px' }}>Mini Morning Brief</h1>
        <p style={{ color: '#52626f', lineHeight: 1.7, fontSize: 18 }}>
          Build a watchlist and view deterministic facts, market metrics, and data-history flags
          calculated from the available historical dataset.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <Link className="button button-primary" href="/watchlist">Manage Watchlist</Link>
          <Link className="nav-link" style={{ background: '#edf3f5' }} href="/brief">View Brief</Link>
        </div>
      </section>
    </main>
  );
}
