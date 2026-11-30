import { useEffect, useMemo, useState } from 'react';
import { api, addDays, formatPln, prettyDate, warsawToday, weekdayOf, type Service } from '../api';

type Step = 'service' | 'date' | 'slot' | 'form' | 'payment';

const BUSINESS_DAYS = new Set([2, 3, 4, 5, 6]);

export default function Home() {
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState('');

  const [step, setStep] = useState<Step>('service');
  const [service, setService] = useState<Service | null>(null);
  const [dates, setDates] = useState<string[]>([]);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<string[]>([]);
  const [slot, setSlot] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [form, setForm] = useState({ customerName: '', customerPhone: '', customerEmail: '' });
  const [submitting, setSubmitting] = useState(false);
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [paymentMode, setPaymentMode] = useState<'stripe' | 'demo' | null>(null);
  const [paymentUrl, setPaymentUrl] = useState('');
  const [demoPaid, setDemoPaid] = useState(false);

  useEffect(() => {
    api<{ services: Service[] }>('/api/services').then((d) => setServices(d.services)).catch((e) => setError(e.message));
    const today = warsawToday();
    const list: string[] = [];
    for (let i = 0; i < 14; i++) {
      const d = addDays(today, i);
      if (BUSINESS_DAYS.has(weekdayOf(d))) list.push(d);
    }
    setDates(list);
    setDate(list[0] ?? '');
  }, []);

  useEffect(() => {
    if (!service || !date) return;
    setLoadingSlots(true);
    setSlots([]);
    setSlot('');
    api<{ slots: string[] }>(`/api/availability?serviceId=${service.id}&date=${date}`)
      .then((d) => setSlots(d.slots))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingSlots(false));
  }, [service, date]);

  const summary = useMemo(() => {
    if (!service || !date || !slot) return null;
    return { service, date, slot };
  }, [service, date, slot]);

  async function submitBooking() {
    if (!summary) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api<{ bookingId: number; payment: { mode: 'stripe' | 'demo'; url?: string } }>('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId: summary.service.id, date: summary.date, slot: summary.slot, ...form }),
      });
      setBookingId(res.bookingId);
      setPaymentMode(res.payment.mode);
      if (res.payment.mode === 'stripe' && res.payment.url) {
        window.location.href = res.payment.url;
        return;
      }
      setPaymentUrl('');
      setStep('payment');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function demoConfirm() {
    if (!bookingId) return;
    setSubmitting(true);
    try {
      await api('/api/payments/demo-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId }),
      });
      setDemoPaid(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <header className="nav">
        <div className="brand">BOOKLY<span className="brand-dot">.</span></div>
        <a className="nav-link" href="#/admin">Panel admina</a>
      </header>

      <section className="hero">
        <p className="eyebrow">Barber shop · rezerwacje online</p>
        <h1>Umów wizytę<br /><em>w kilka kliknięć</em></h1>
        <p className="hero-sub">Wybierz usługę, wolny termin i zapłać zaliczkę online. Bez telefonów, bez czekania.</p>
        <a className="btn btn-gold" href="#rezerwacja">Zarezerwuj termin</a>
      </section>

      <section className="section" id="uslugi">
        <h2 className="section-title">Usługi i cennik</h2>
        <div className="cards">
          {services.map((s) => (
            <div className="card" key={s.id}>
              <h3>{s.name}</h3>
              <p className="card-desc">{s.description}</p>
              <p className="card-meta">{s.durationMin} min · zaliczka {formatPln(s.depositCents)}</p>
              <p className="card-price">{formatPln(s.priceCents)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="rezerwacja">
        <h2 className="section-title">Rezerwacja</h2>
        <div className="booking">
          <ol className="steps">
            {(['service', 'date', 'slot', 'form', 'payment'] as Step[]).map((s, i) => (
              <li key={s} className={step === s ? 'active' : ''}>{i + 1}. {labelOf(s)}</li>
            ))}
          </ol>

          {error && <p className="error">{error}</p>}

          {step === 'service' && (
            <div className="cards">
              {services.map((s) => (
                <button className="card card-btn" key={s.id} onClick={() => { setService(s); setStep('date'); }}>
                  <h3>{s.name}</h3>
                  <p className="card-meta">{s.durationMin} min</p>
                  <p className="card-price">{formatPln(s.priceCents)}</p>
                  <p className="card-cta">Wybierz →</p>
                </button>
              ))}
            </div>
          )}

          {step === 'date' && (
            <div>
              <p className="pick-label">Wybrana usługa: <strong>{service?.name}</strong> <button className="link" onClick={() => setStep('service')}>zmień</button></p>
              <div className="date-grid">
                {dates.map((d) => (
                  <button key={d} className={`date-chip ${d === date ? 'selected' : ''}`} onClick={() => setDate(d)}>
                    {prettyDate(d)}
                  </button>
                ))}
              </div>
              <div className="row-end"><button className="btn btn-gold" disabled={!date} onClick={() => setStep('slot')}>Dalej</button></div>
            </div>
          )}

          {step === 'slot' && (
            <div>
              <p className="pick-label">{service?.name} · {date && prettyDate(date)} <button className="link" onClick={() => setStep('date')}>zmień</button></p>
              {loadingSlots && <p>Ładowanie terminów…</p>}
              {!loadingSlots && slots.length === 0 && <p className="muted">Brak wolnych terminów tego dnia.</p>}
              <div className="slot-grid">
                {slots.map((s) => (
                  <button key={s} className={`slot-chip ${s === slot ? 'selected' : ''}`} onClick={() => setSlot(s)}>{s}</button>
                ))}
              </div>
              <div className="row-end"><button className="btn btn-gold" disabled={!slot} onClick={() => setStep('form')}>Dalej</button></div>
            </div>
          )}

          {step === 'form' && (
            <div className="form">
              <p className="pick-label">{service?.name} · {date && prettyDate(date)} · {slot} <button className="link" onClick={() => setStep('slot')}>zmień</button></p>
              <label>Imię i nazwisko
                <input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="Jan Kowalski" />
              </label>
              <label>Telefon
                <input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="600 100 200" />
              </label>
              <label>E-mail
                <input value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} placeholder="jan@example.com" />
              </label>
              <p className="muted">Zaliczka: <strong>{service && formatPln(service.depositCents)}</strong> — płatna online. Pozostała kwota na miejscu.</p>
              <div className="row-end">
                <button className="btn btn-gold" disabled={submitting} onClick={submitBooking}>{submitting ? 'Przetwarzanie…' : 'Przejdź do płatności'}</button>
              </div>
            </div>
          )}

          {step === 'payment' && (
            <div className="form">
              {paymentMode === 'demo' && !demoPaid && (
                <>
                  <p>Tryb demo (bez kluczy Stripe): zasymuluj wpłatę zaliczki {service && formatPln(service.depositCents)}.</p>
                  <button className="btn btn-gold" disabled={submitting} onClick={demoConfirm}>{submitting ? '…' : 'Zapłać zaliczkę (demo)'}</button>
                </>
              )}
              {demoPaid && (
                <>
                  <p className="ok">Zaliczka opłacona. Rezerwacja potwierdzona.</p>
                  <a className="btn btn-gold" href={`#/success?id=${bookingId}`}>Zobacz potwierdzenie</a>
                </>
              )}
              {paymentMode === 'stripe' && <p className="muted">Przekierowujemy do Stripe…</p>}
            </div>
          )}
        </div>
      </section>

      <footer className="footer">
        <p>BOOKLY — demo MVP. Godziny: wt–sob 9:00–18:00.</p>
        <p><a className="nav-link" href="#/admin">Panel admina</a></p>
      </footer>
    </div>
  );
}

function labelOf(s: Step): string {
  return { service: 'Usługa', date: 'Termin', slot: 'Godzina', form: 'Dane', payment: 'Płatność' }[s];
}
