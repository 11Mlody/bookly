import { useEffect, useState } from 'react';
import { api, formatPln, prettyDate, type Booking } from '../api';
import { Link, navigate } from '../router';

export default function Confirm() {
  const id = new URLSearchParams(window.location.search).get('booking');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) {
      setError('Brak numeru rezerwacji.');
      return;
    }
    let alive = true;
    let tries = 0;
    const tick = async () => {
      try {
        const d = await api<{ booking: Booking }>(`/api/bookings/${id}`);
        if (!alive) return;
        setBooking(d.booking);
        const settled = d.booking.paymentStatus === 'paid' || d.booking.status === 'cancelled';
        if (!settled && tries++ < 15) setTimeout(tick, 2000);
      } catch {
        if (alive) setError('Nie znaleźliśmy tej rezerwacji.');
      }
    };
    tick();
    return () => { alive = false; };
  }, [id]);

  return (
    <main className="container confirm-wrap">
      <div className="confirm-card">
        <div className="confirm-rule" />
        {error && (
          <>
            <h1 className="display-2">Nie ma takiej rezerwacji.</h1>
            <p className="confirm-note">{error}</p>
            <div className="confirm-actions">
              <Link to="/" className="btn btn-outline">Wróć na stronę główną</Link>
            </div>
          </>
        )}

        {!error && !booking && <p className="muted">Wczytujemy rezerwację…</p>}

        {booking && (
          <>
            <h1 className="display-2">Rezerwacja przyjęta.</h1>
            <div className="confirm-code">{booking.code}</div>
            <p className="confirm-note">
              {booking.customerEmail
                ? `Potwierdzenie na adres ${booking.customerEmail} (demo: e-maila nie wysyłamy).`
                : 'Zapisz kod — przyda się przy zmianie terminu.'}
            </p>

            <div className="confirm-lines">
              {booking.serviceName} · {prettyDate(booking.date)} · {booking.time}–{booking.endTime}
            </div>
            <div className="confirm-lines">
              {booking.paymentStatus === 'paid'
                ? `Zaliczka ${formatPln(booking.depositCents)} opłacona · na miejscu ${formatPln(booking.priceCents - booking.depositCents)}`
                : booking.status === 'cancelled'
                  ? 'Rezerwacja anulowana.'
                  : `Zaliczka ${formatPln(booking.depositCents)} — oczekujemy na potwierdzenie płatności.`}
            </div>

            <div className="confirm-meta">
              <span>ul. Przykładowa 12, 20-001 Lublin</span>
              <a href="tel:+48600000000">+48 600 000 000</a>
            </div>

            <div className="confirm-actions">
              <Link to="/" className="btn btn-outline">Wróć na stronę główną</Link>
              <button className="btn btn-primary" onClick={() => navigate('/rezerwacja')}>Zmień rezerwację</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
