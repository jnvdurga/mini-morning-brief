import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mini Morning Brief',
  description: 'A factual watchlist and morning market brief',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="container">
          <nav className="nav" aria-label="Main navigation">
            <Link className="brand" href="/">Mini Morning Brief</Link>
            <div className="nav-links">
              <Link className="nav-link" href="/watchlist">Watchlist</Link>
              <Link className="nav-link" href="/brief">Morning Brief</Link>
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
