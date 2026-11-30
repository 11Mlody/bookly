import { useEffect, useMemo, useState } from 'react';
import {
  api, addDays, dayNumber, formatPln, GROUP_LABELS, monthCells, monthLabel, monthOf,
  prettyDate, shiftMonth, slotGroup, warsawToday, type Config, type Service,
} from '../api';
import { Link, navigate } from '../router';
import PaymentForm from '../components/PaymentForm';

type Step = 1 | 2 | 3;
type Group = 'morning' | 'afternoon' | 'evening';
const GROUPS: Group[] = ['morning', 'afternoon', 'evening'];
const STEP_NAMES: Record<Step, string> = { 1: 'Usługa', 2: 'Termin', 3: 'Dane' };

export default function Booking() {
  const today = useMemo(() => warsawToday(), []);
  const lastDate = useMemo(() => addDays(today, 60), [today]);

  const [step, setStep] = useState<Step>(1);
  const [services, setServices] = useState<Service[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [month, setMonth] = useState(() => monthOf(warsawToday()));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  const [reload, setReload] = useState(0);
  const [announce, setAnnounce] = useState('');
  const [form, setForm] = useState({ customerName: '', customerPhone: '', customerEmail: '', notes: '' });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [payError, setPayError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<{ id: number; code: string } | null>(null);
  const [clientSecret, setClientSecret] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);

  const service = services.find((s) => s.id === serviceId) ?? null;

  // initial data + deep links from the home page card
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const wantedService = Number(q.get('usluga'));
    const wantedDate = q.get('data') || '';
    const wantedSlot = q.get('godzina') || '';
    api<{ services: Service[] }>('/api/services')
      .then((d) => {
        setServices(d.services);
        if (wantedService && d.services.some((s) => s.id === wantedService)) {
          setServiceId(wantedService);
          if (/^\d{4}-\d{2}-\d{2}$/.test(wantedDate)) {
            setDate(wantedDate);
            setMonth(monthOf(wantedDate));
            if (/^\d{2}:\d{2}$/.test(wantedSlot)) {
              setSlot(wantedSlot);
              setStep(3);
            } else {
              setStep(2);
            }
          }
        }
      })
      .catch(() => {});
    api<Config>('/api/config').then(setConfig).catch(() => {});
  }, []);

  // month availability counts (current + next month for the "next free days" links)
  useEffect(() => {
    if (!serviceId) return;
    let alive = true;
    const next = shiftMonth(month, 1);
    Promise.all([
      api<{ days: Array<{ date: string; slots: number }> }>(`/api/month?serviceId=${serviceId}&month=${month}`),
      api<{ days: Array<{ date: string; slots: number }> }>(`/api/month?serviceId=${serviceId}&month=${next}`),
    ])
      .then(([a, b]) => {
        if (!alive) return;
        const map: Record<string, number> = {};
        for (const d of [...a.days, ...b.days]) map[d.date] = d.slots;
        setCounts(map);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [serviceId, month]);

  // free slots for the selected day
  useEffect(() => {
    if (!serviceId || !date) { setSlots(null); return; }
    let alive = true;
    setSlotsLoading(true);
    setSlotsError(false);
    setSlots(null);
    api<{ slots: string[] }>(`/api/availability?serviceId=${serviceId}&date=${date}`)
      .then((d) => {
        if (!alive) return;
        setSlots(d.slots);
        if (slot && !d.slots.includes(slot)) {
          setSlot('');
          setAnnounce('Wybrany termin nie jest już dostępny.');
        }
      })
      .catch(() => { if (alive) setSlotsError(true); })
      .finally(() => { if (alive) setSlotsLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, date, reload]);

  const cells = useMemo(() => monthCells(month), [month]);

  const nextFreeDays = useMemo(() => {
    const from = date || today;
    return Object.keys(counts)
      .filter((d) => d > from && counts[d] > 0)
      .sort()
      .slice(0, 3);
  }, [counts, date, today]);

  const groupedSlots = useMemo(() => {
    if (!slots) return [] as Array<{ key: Group; slots: string[] }>;
    return GROUPS
      .map((key) => ({ key, slots: slots.filter((t) => slotGroup(t) === key) }))
      .filter((g) => g.slots.length > 0);
  }, [slots]);

  function chooseService(s: Service) {
    setServiceId(s.id);
    setDate('');
    setSlot('');
    setMonth(monthOf(today));
    setStep(2);
  }

  function selectDate(d: string) {
    setDate(d);
    setSlot('');
    setAnnounce(`Wybrano ${prettyDate(d)}`);
  }

  function selectSlot(t: string) {
    setSlot(t);
    setAnnounce(`Wybrano ${t}, ${prettyDate(date)}`);
  }

  function handleDayKey(e: React.KeyboardEvent<HTMLButtonElement>, delta: number) {
    e.preventDefault();
    const grid = e.currentTarget.closest('.cal-grid');
    if (!grid) return;
    const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('button.day:not(:disabled)'));
    const idx = buttons.indexOf(e.currentTarget);
    buttons[idx + delta]?.focus();
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (form.customerName.trim().length < 2) next.customerName = 'Podaj imię i nazwisko.';
    if (!/^\+?[0-9\s-]{9,15}$/.test(form.customerPhone.trim())) next.customerPhone = 'Podaj poprawny numer telefonu.';
    if (form.customerEmail.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.customerEmail.trim())) {
      next.customerEmail = 'Podaj poprawny adres e-mail.';
    }
    if (!agree) next.agree = 'Zaakceptuj regulamin i politykę prywatności.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handlePay() {
    if (clientSecret || submitting) return;
    if (!service || !date || !slot) {
      setPayError('Wybierz usługę, dzień i godzinę.');
      return;
    }
    if (!validate()) return;
    setSubmitting(true);
    setPayError('');
    try {
      if (!booking) {
        const res = await api<{
          bookingId: number;
          code: string;
          payment: { mode: 'stripe' | 'demo'; clientSecret?: string };
        }>('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId: service.id,
            date,
            slot,
            customerName: form.customerName.trim(),
            customerPhone: form.customerPhone.trim(),
            customerEmail: form.customerEmail.trim(),
            notes: form.notes.trim(),
          }),
        });
        setBooking({ id: res.bookingId, code: res.code });
        if (res.payment.mode === 'stripe' && res.payment.clientSecret) {
          setClientSecret(res.payment.clientSecret);
          return;
        }
        await api('/api/payments/demo-confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookingId: res.bookingId }),
        });
        navigate(`/rezerwacja/potwierdzenie?booking=${res.bookingId}`);
      }
    } catch (e: any) {
      if (e?.message === 'slot already taken' || e?.message === 'slot is too soon') {
        setPayError('Ten termin został właśnie zajęty. Wróć i wybierz inny.');
      } else {
        setPayError('Nie udało się zarezerwować. Spróbuj ponownie.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const summaryPrice = service ? service.priceCents : 0;
  const summaryDeposit = service ? service.depositCents : 0;

  function renderSummaryRows() {
    return (
      <div className="summary-rows">
        <div className="summary-row"><span>Zaliczka online</span><span className="v">{formatPln(summaryDeposit)}</span></div>
        <div className="summary-row"><span>Na miejscu</span><span className="v">{formatPln(Math.max(summaryPrice - summaryDeposit, 0))}</span></div>
      </div>
    );
  }

  function renderSummaryTotal() {
    return (
      <div className="summary-total">
        <span className="label">Razem</span>
        <span className="amount">{formatPln(summaryPrice)}</span>
      </div>
    );
  }

  return (
    <>
      <header className="booking-header">
        <div className="container header-inner">
          <Link to="/" className="brand">Bookly<span className="brand-dot">.</span></Link>
          <button className="back-link" onClick={() => navigate('/')}>← Wróć</button>
        </div>
      </header>

      <main className="container">
        <div className="stepper" aria-hidden="true">
          {([1, 2, 3] as Step[]).map((n, i) => (
            <span key={n} style={{ display: 'contents' }}>
              <span className={`stepper-item ${step === n ? 'active' : ''} ${step > n ? 'done' : ''}`}>
                <span className="n">{String(n).padStart(2, '0')}</span>
                <span className="t">{STEP_NAMES[n]}</span>
              </span>
              {i < 2 && <span className="stepper-line" />}
            </span>
          ))}
        </div>
        <div className="stepper-mobile" aria-hidden="true">
          {([1, 2, 3] as Step[]).map((n) => (
            <span key={n} className={`seg ${step >= n ? 'on' : ''}`} />
          ))}
        </div>

        <div className="booking-layout">
          <section className="booking-main">
            {step === 1 && (
              <>
                <div className="panel-heading">
                  <h2>Usługa</h2>
                  <span className="meta label">wybierz jedną</span>
                </div>
                <div className="pick-list" role="radiogroup" aria-label="Wybierz usługę">
                  {services.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={s.id === serviceId}
                      className="pick-row"
                      onClick={() => chooseService(s)}
                    >
                      <span>
                        <span className="pick-name">{s.name}</span>
                        <span className="pick-meta">{s.durationMin} min · zaliczka {formatPln(s.depositCents)}</span>
                      </span>
                      <span className="pick-price">{formatPln(s.priceCents)}</span>
                      <span className="arrow" aria-hidden="true">→</span>
                    </button>
                  ))}
                </div>
                <div className="panel-actions">
                  <button className="btn btn-primary" onClick={() => setStep(2)} disabled={!serviceId}>
                    Dalej: termin →
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="panel-heading">
                  <h2>Termin</h2>
                  <span className="meta label">{service ? `${service.durationMin} min` : 'wybierz dzień'}</span>
                </div>
                <div className="cal-head">
                  <div className="cal-cluster">
                    <span className="cal-title">{monthLabel(month)}</span>
                    <div className="cal-nav">
                      <button
                        className="cal-btn"
                        aria-label="Poprzedni miesiąc"
                        disabled={month <= monthOf(today)}
                        onClick={() => setMonth(shiftMonth(month, -1))}
                      >‹</button>
                      <button
                        className="cal-btn"
                        aria-label="Następny miesiąc"
                        disabled={month >= monthOf(lastDate)}
                        onClick={() => setMonth(shiftMonth(month, 1))}
                      >›</button>
                    </div>
                  </div>
                  <button
                    className="cal-today"
                    onClick={() => { setMonth(monthOf(today)); if (counts[today] > 0) selectDate(today); }}
                  >
                    Dziś
                  </button>
                </div>
                <div className="cal-weekdays" aria-hidden="true">
                  {['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map((d) => <span key={d}>{d}</span>)}
                </div>
                <div
                  className="cal-grid"
                  role="grid"
                  data-loading={Object.keys(counts).length === 0 ? 'true' : 'false'}
                  aria-label={`Kalendarz — ${monthLabel(month)}`}
                >
                  {cells.map((c, i) => {
                    if (!c) return <span key={`blank-${i}`} className="day blank" />;
                    const count = counts[c.date] ?? 0;
                    const inRange = c.date >= today && c.date <= lastDate;
                    const enabled = inRange && count > 0;
                    const weekday = new Date(`${c.date}T12:00:00Z`).getUTCDay();
                    const cls = [
                      'day',
                      c.date === date ? 'selected' : '',
                      c.date === today ? 'today' : '',
                      c.date < today ? 'past' : '',
                      weekday === 0 || weekday === 6 ? 'weekend' : '',
                    ].filter(Boolean).join(' ');
                    return (
                      <button
                        key={c.date}
                        type="button"
                        className={cls}
                        disabled={!enabled}
                        aria-pressed={c.date === date}
                        aria-label={prettyDate(c.date)}
                        onClick={() => selectDate(c.date)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowLeft') handleDayKey(e, -1);
                          if (e.key === 'ArrowRight') handleDayKey(e, 1);
                          if (e.key === 'ArrowUp') handleDayKey(e, -7);
                          if (e.key === 'ArrowDown') handleDayKey(e, 7);
                        }}
                      >
                        {c.day}
                      </button>
                    );
                  })}
                </div>

                <div className="cal-divider" />

                {!date && <p className="muted">Wybierz dzień, aby zobaczyć godziny.</p>}

                {date && (
                  <div className="day-heading">
                    <span className="date">{prettyDate(date)}</span>
                    <span className="meta">{service?.durationMin} min</span>
                  </div>
                )}

                {date && slotsLoading && (
                  <div className="slots-loading" aria-hidden="true">
                    <div className="skeleton" />
                    <div className="skeleton" />
                    <div className="skeleton" />
                  </div>
                )}

                {date && slotsError && (
                  <div style={{ marginTop: 24 }}>
                    <div className="banner-error">Nie udało się pobrać terminów.</div>
                    <div style={{ marginTop: 12 }}>
                      <button className="btn btn-outline" onClick={() => setReload((v) => v + 1)}>Spróbuj ponownie</button>
                    </div>
                  </div>
                )}

                {date && slots && slots.length === 0 && !slotsLoading && (
                  <div className="no-slots">
                    <p>Brak wolnych terminów w tym dniu.</p>
                    {nextFreeDays.length > 0 && (
                      <>
                        <p style={{ marginTop: 8 }}>Najbliższe wolne:</p>
                        <div className="next-links">
                          {nextFreeDays.map((d) => (
                            <button key={d} className="next-chip" onClick={() => selectDate(d)}>
                              {['nd', 'pn', 'wt', 'śr', 'czw', 'pt', 'sob'][new Date(d + 'T12:00:00Z').getUTCDay()]} {dayNumber(d)}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {date && !slotsLoading && !slotsError && slots && slots.length > 0 && (
                  <>
                    {groupedSlots.map((g) => (
                      <div className="slot-group" key={g.key}>
                        <p className="slot-group-label label">{GROUP_LABELS[g.key]}</p>
                        <div className="slot-grid" role="radiogroup" aria-label={`Godziny — ${GROUP_LABELS[g.key]}`}>
                          {g.slots.map((t) => (
                            <button
                              key={t}
                              type="button"
                              role="radio"
                              aria-checked={slot === t}
                              className="slot"
                              onClick={() => selectSlot(t)}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <p className="slot-announce" aria-live="polite">
                      {slot ? `Wybrano ${slot}, ${prettyDate(date)}` : ''}
                    </p>
                  </>
                )}
              </>
            )}

            {step === 3 && (!service || !date || !slot) && (
              <div className="no-slots">
                <p>Najpierw wybierz usługę i termin.</p>
                <div style={{ marginTop: 12 }}>
                  <button className="btn btn-outline" onClick={() => setStep(2)}>Wróć do terminu</button>
                </div>
              </div>
            )}

            {step === 3 && service && date && slot && (
              <>
                <div className="panel-heading">
                  <h2>Dane</h2>
                  <span className="meta label">{service.durationMin} min</span>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="f-name">Imię i nazwisko <span className="req">*</span></label>
                    <input
                      id="f-name"
                      className="input"
                      placeholder="np. Anna Kowalska"
                      value={form.customerName}
                      aria-invalid={!!errors.customerName}
                      aria-describedby={errors.customerName ? 'err-name' : undefined}
                      onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                      autoComplete="name"
                    />
                    {errors.customerName && <span id="err-name" className="field-error">{errors.customerName}</span>}
                  </div>
                  <div className="field">
                    <label htmlFor="f-phone">Telefon <span className="req">*</span></label>
                    <input
                      id="f-phone"
                      className="input"
                      placeholder="np. 600 100 200"
                      value={form.customerPhone}
                      aria-invalid={!!errors.customerPhone}
                      aria-describedby={errors.customerPhone ? 'err-phone' : undefined}
                      onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                      autoComplete="tel"
                      inputMode="tel"
                    />
                    {errors.customerPhone && <span id="err-phone" className="field-error">{errors.customerPhone}</span>}
                  </div>
                  <div className="field full">
                    <label htmlFor="f-email">E-mail (opcjonalnie — potwierdzenie)</label>
                    <input
                      id="f-email"
                      className="input"
                      placeholder="np. anna@example.com"
                      value={form.customerEmail}
                      aria-invalid={!!errors.customerEmail}
                      aria-describedby={errors.customerEmail ? 'err-email' : undefined}
                      onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                      autoComplete="email"
                      inputMode="email"
                    />
                    {errors.customerEmail && <span id="err-email" className="field-error">{errors.customerEmail}</span>}
                  </div>
                  <div className="field full">
                    <label htmlFor="f-notes">Uwagi dla barbera (opcjonalnie)</label>
                    <textarea
                      id="f-notes"
                      className="textarea"
                      placeholder="np. krótko po bokach"
                      rows={3}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>
                </div>

                <div className="pay-box" style={{ marginTop: 24 }}>
                  <div className="pay-title">
                    <span className="label">Płatność — zaliczka {formatPln(service.depositCents)}</span>
                    <span className="label faint">Stripe test mode</span>
                  </div>
                  {clientSecret && config?.publishableKey ? (
                    <PaymentForm
                      publishableKey={config.publishableKey}
                      clientSecret={clientSecret}
                      amountCents={service.depositCents}
                      onSuccess={() => navigate(`/rezerwacja/potwierdzenie?booking=${booking?.id ?? ''}`)}
                      onError={setPayError}
                    />
                  ) : (
                    <div className="demo-pay">
                      <span className="demo-badge">Tryb demo</span>
                      <p>
                        W tym środowisku płatność jest symulowana. W produkcji ten krok obsługuje
                        Stripe Payment Element (karta testowa 4242 4242 4242 4242).
                      </p>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 16 }}>
                  <label className="check-row">
                    <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>Akceptuję regulamin i politykę prywatności. <span className="req">*</span></span>
                  </label>
                  {errors.agree && <p className="field-error" style={{ marginTop: 8 }}>{errors.agree}</p>}
                </div>

                <div aria-live="polite">
                  {payError && <div className="banner-error stripe-banner" style={{ marginTop: 16 }}>{payError}</div>}
                </div>

                {!clientSecret && (
                  <div className="form-actions">
                    <button className="btn btn-primary btn-block" onClick={handlePay} disabled={submitting}>
                      {submitting ? 'Przetwarzam…' : `Zapłać ${formatPln(service.depositCents)} i zarezerwuj`}
                    </button>
                    <p className="form-foot">Bezpieczna płatność Stripe · anulowanie do 24 h przed wizytą</p>
                  </div>
                )}
              </>
            )}
          </section>

          <aside className="summary" aria-label="Podsumowanie rezerwacji">
            <span className="label">Podsumowanie</span>
            <div className="summary-title">{service ? service.name : 'Wybierz usługę'}</div>
            <div className="summary-sub">
              {service && date && slot ? `${prettyDate(date)} · ${slot}–${endTime(slot, service.durationMin)}` : service ? `${service.durationMin} min` : '—'}
            </div>
            {renderSummaryTotal()}
            {renderSummaryRows()}
            <div className="summary-actions">
              {step === 2 && (
                <button className="btn btn-primary btn-block" disabled={!slot} onClick={() => setStep(3)}>
                  Dalej: dane →
                </button>
              )}
              {step === 3 && !clientSecret && (
                <span className="summary-hint">Płatność w formularzu obok.</span>
              )}
              {step > 1 && !clientSecret && (
                <button className="summary-change" onClick={() => setStep(2)}>Zmień termin</button>
              )}
            </div>
            <p className="summary-hint">Zaliczka online, resztę płacisz na miejscu.</p>
          </aside>
        </div>
      </main>

      <div className="booking-mobile-bar">
        <button className="price" onClick={() => setSheetOpen((v) => !v)} aria-expanded={sheetOpen}>
          Razem: {service ? formatPln(service.priceCents) : '—'}
        </button>
        <button
          className="btn btn-primary"
          disabled={step === 1 ? !serviceId : step === 2 ? !slot : submitting}
          onClick={() => {
            if (step === 1) setStep(2);
            else if (step === 2) setStep(3);
            else handlePay();
          }}
        >
          {step === 1 ? 'Dalej' : step === 2 ? 'Dalej' : 'Zapłać'}
        </button>
      </div>

      {sheetOpen && (
        <div className="booking-mobile-sheet" role="dialog" aria-label="Podsumowanie">
          <div className="panel-heading">
            <h2 style={{ fontSize: 19 }}>{service ? service.name : 'Podsumowanie'}</h2>
            <button className="cal-today" onClick={() => setSheetOpen(false)}>Zamknij</button>
          </div>
          <div className="summary-sub">
            {service && date && slot ? `${prettyDate(date)} · ${slot}–${endTime(slot, service.durationMin)}` : '—'}
          </div>
          {renderSummaryTotal()}
          {renderSummaryRows()}
        </div>
      )}
    </>
  );
}

function endTime(time: string, durationMin: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + durationMin;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
