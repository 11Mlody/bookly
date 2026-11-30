import { useCallback, useEffect, useState } from 'react';
import { api, formatPln, prettyDate, type BookingView } from '../api';

const TOKEN_KEY = 'bookly_admin_token';

export default function Admin() {
  const [token, setToken] = useState<string | null>(localStorage.getItem(TOKEN_KEY));
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState<BookingView[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (t: string, f: string) => {
    setLoading(true);
    setError('');
    try {
      const qs = f ? `?status=${f}` : '';
      const d = await api<{ bookings: BookingView[] }>(`/api/admin/bookings${qs}`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      setBookings(d.bookings);
    } catch (e: any) {
      setError(e.message);
      if (e.message === 'unauthorized') logout();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load(token, filter);
  }, [token, filter, load]);

  async function login() {
    setError('');
    try {
      const d = await api<{ token: string }>('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      localStorage.setItem(TOKEN_KEY, d.token);
      setToken(d.token);
    } catch (e: any) {
      setError('Złe hasło');
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setBookings([]);
  }

  async function cancel(id: number) {
    if (!token || !confirm('Anulować tę rezerwację?')) return;
    try {
      await api(`/api/admin/bookings/${id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      load(token, filter);
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!token) {
    return (
      <div className="page">
        <header className="nav"><div className="brand">BOOKLY<span className="brand-dot">.</span></div><a className="nav-link" href="#/">Strona główna</a></header>
        <section className="section narrow">
          <h2 className="section-title">Panel admina</h2>
          <div className="form">
            <label>Hasło
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="row-end"><button className="btn btn-gold" onClick={login}>Zaloguj</button></div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="nav">
        <div className="brand">BOOKLY<span className="brand-dot">.</span></div>
        <div>
          <a className="nav-link" href="#/">Strona główna</a>
          <button className="link" onClick={logout}>Wyloguj</button>
        </div>
      </header>
      <section className="section">
        <h2 className="section-title">Rezerwacje</h2>
        <div className="filters">
          {[['', 'Wszystkie'], ['confirmed', 'Potwierdzone'], ['pending_payment', 'Oczekujące'], ['cancelled', 'Anulowane']].map(([v, l]) => (
            <button key={v} className={`chip ${filter === v ? 'selected' : ''}`} onClick={() => setFilter(v)}>{l}</button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        {loading && <p>Ładowanie…</p>}
        <table className="table">
          <thead>
            <tr><th>ID</th><th>Usługa</th><th>Data</th><th>Godzina</th><th>Klient</th><th>Kontakt</th><th>Cena</th><th>Zaliczka</th><th>Status</th><th>Płatność</th><th></th></tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td>{b.id}</td>
                <td>{b.serviceName}</td>
                <td>{prettyDate(b.date)}</td>
                <td>{b.time}–{b.endTime}</td>
                <td>{b.customerName}</td>
                <td>{b.customerPhone}<br />{b.customerEmail}</td>
                <td>{formatPln(b.priceCents)}</td>
                <td>{formatPln(b.depositCents)}</td>
                <td><span className={`badge ${b.status}`}>{statusLabel(b.status)}</span></td>
                <td><span className={`badge pay-${b.paymentStatus}`}>{payLabel(b.paymentStatus)}</span></td>
                <td>{b.status !== 'cancelled' && <button className="btn btn-danger" onClick={() => cancel(b.id)}>Anuluj</button>}</td>
              </tr>
            ))}
            {!loading && bookings.length === 0 && <tr><td colSpan={11} className="muted">Brak rezerwacji.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function statusLabel(s: string): string {
  return { confirmed: 'potwierdzona', pending_payment: 'oczekuje na płatność', cancelled: 'anulowana' }[s] ?? s;
}
function payLabel(s: string): string {
  return { paid: 'opłacona', unpaid: 'nieopłacona', refunded: 'zwrócona' }[s] ?? s;
}
