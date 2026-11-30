import { useEffect, useState } from 'react';
import { api, formatPln, prettyDate, type BookingView } from '../api';

export default function Success() {
  const id = new URLSearchParams(window.location.hash.split('?')[1] || '').get('id');
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let alive = true;
    let tries = 0;
    const tick = async () => {
      try {
        const d = await api<{ booking: BookingView }>(`/api/bookings/${id}`);
        if (!alive) return;
        setBooking(d.booking);
        if (d.booking.paymentStatus !== 'paid' && tries++ < 15) setTimeout(tick, 2000);
      } catch (e: any) {
        if (alive) setError(e.message);
      }
    };
    tick();
    return () => { alive = false; };
  }, [id]);

  return (
    <div className="page">
      <header className="nav"><div className="brand">BOOKLY<span className="brand-dot">.</span></div><a className="nav-link" href="#/">Strona główna</a></header>
      <section className="section narrow">
        <h2 className="section-title">Potwierdzenie rezerwacji</h2>
        {error && <p className="error">{error}</p>}
        {!booking && !error && <p>Ładowanie…</p>}
        {booking && (
          <div className="card">
            <h3>{booking.serviceName}</h3>
            <p>{prettyDate(booking.date)}, godz. {booking.time}–{booking.endTime} ({booking.durationMin} min)</p>
            <p>Klient: {booking.customerName}</p>
            <p>Zaliczka: <strong>{formatPln(booking.depositCents)}</strong> — {booking.paymentStatus === 'paid' ? 'opłacona' : 'oczekuje na płatność'}</p>
            <p>Status: <span className={`badge ${booking.status}`}>{booking.status === 'confirmed' ? 'potwierdzona' : booking.status}</span></p>
            <p className="muted">Do zapłaty na miejscu: {formatPln(booking.priceCents - booking.depositCents)}</p>
            <a className="btn btn-gold" href="#/">Wróć na stronę główną</a>
          </div>
        )}
      </section>
    </div>
  );
}
