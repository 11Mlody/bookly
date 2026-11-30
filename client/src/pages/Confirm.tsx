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

  const paid = booking?.paymentStatus === 'paid';
  const dueOnSite =
    booking && paid ? Math.max(booking.priceCents - booking.depositCents, 0) : null;

  return (
    <main className="container confirm-wrap">
      <div className="confirm-grid">
        <div className="confirm-left">
          {error && (
            <>
              <h1 className="confirm-title">Nie ma takiej rezerwacji.</h1>
              <p className="confirm-note">{error}</p>
              <div className="confirm-actions">
                <Link to="/" className="confirm-cta">Wróć na stronę główną</Link>
              </div>
            </>
          )}

          {!error && !booking && <p className="muted">Wczytujemy rezerwację…</p>}

          {booking && (
            <>
              <h1 className="confirm-title">
                {booking.status === 'cancelled' ? 'Rezerwacja anulowana.' : 'Rezerwacja przyjęta.'}
              </h1>

              <div className="confirm-meta-block">
                <span className="confirm-rule" aria-hidden="true" />
                <span className="label confirm-code-label">Numer rezerwacji</span>
                <span className="confirm-code">{booking.code}</span>
              </div>

              <p className="confirm-note">
                {booking.customerEmail
                  ? `Potwierdzenie na adres ${booking.customerEmail} (demo: e-maila nie wysyłamy).`
                  : 'Zapisz kod — przyda się przy zmianie terminu.'}
              </p>

              <dl className="confirm-dl">
                <div>
                  <dt>Usługa</dt>
                  <dd>{booking.serviceName}</dd>
                </div>
                <div>
                  <dt>Termin</dt>
                  <dd className="muted">{prettyDate(booking.date)} · {booking.time}–{booking.endTime}</dd>
                </div>
                <div>
                  <dt>Zaliczka</dt>
                  <dd>
                    {paid
                      ? `${formatPln(booking.depositCents)} opłacona`
                      : booking.status === 'cancelled'
                        ? 'Zwrot w toku'
                        : `${formatPln(booking.depositCents)} — czekamy na potwierdzenie`}
                  </dd>
                </div>
                <div>
                  <dt>Do zapłaty na miejscu</dt>
                  <dd>{dueOnSite === null ? '—' : formatPln(dueOnSite)}</dd>
                </div>
                <div>
                  <dt>Adres</dt>
                  <dd className="muted">ul. Przykładowa 12, 20-001 Lublin</dd>
                </div>
                <div>
                  <dt>Telefon</dt>
                  <dd className="muted">+48 600 000 000</dd>
                </div>
              </dl>

              <div className="confirm-actions">
                <Link to="/" className="confirm-cta">Wróć na stronę główną</Link>
                <button className="confirm-link" onClick={() => navigate('/rezerwacja')}>
                  Zmień rezerwację
                </button>
              </div>
            </>
          )}
        </div>

        <div className="confirm-right" aria-hidden="true">
          {booking && <span className="confirm-hour">{booking.time}</span>}
        </div>
      </div>
    </main>
  );
}
