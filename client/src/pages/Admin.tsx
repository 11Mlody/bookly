import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ADMIN_TOKEN_KEY, api, formatPln, plVisits, prettyDate, warsawToday, type Booking } from '../api';
import { Link, navigate } from '../router';

type Tab = 'all' | 'today' | 'upcoming' | 'cancelled';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'today', label: 'Dziś' },
  { id: 'upcoming', label: 'Nadchodzące' },
  { id: 'cancelled', label: 'Anulowane' },
];
const REASONS = ['Klient', 'Brak miejsca', 'Inne'];

function StatusChip({ booking }: { booking: Booking }) {
  if (booking.status === 'cancelled') return <span className="status cancelled">Anulowana</span>;
  if (booking.paymentStatus === 'paid') return <span className="status paid">Opłacona</span>;
  return <span className="status pending">Oczekuje</span>;
}

function depositLabel(b: Booking): string {
  return b.paymentStatus === 'paid' || b.paymentStatus === 'refunded' ? formatPln(b.depositCents) : '—';
}

function createdLabel(iso?: string): string {
  if (!iso) return '—';
  const [date, time] = iso.split('T');
  if (!date || !time) return iso;
  return `${date.slice(8, 10)}.${date.slice(5, 7)} ${time.slice(0, 5)}`;
}

export default function Admin() {
  const today = warsawToday();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [live, setLive] = useState('');

  const load = useCallback(async () => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) {
      navigate('/admin/login');
      return;
    }
    try {
      const d = await api<{ bookings: Booking[] }>('/api/admin/bookings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setBookings(d.bookings);
      setError('');
    } catch (e: any) {
      if (e?.status === 401) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        navigate('/admin/login');
        return;
      }
      setError('Nie udało się pobrać rezerwacji. Odśwież stronę.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => {
    const list = bookings ?? [];
    const inSeven = (() => {
      const d = new Date(`${today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 7);
      return d.toISOString().slice(0, 10);
    })();
    const todayList = list.filter((b) => b.date === today && b.status !== 'cancelled');
    const next7 = list.filter((b) => b.date >= today && b.date <= inSeven && b.status !== 'cancelled');
    return {
      today: todayList.length,
      todayRevenue: todayList.reduce((sum, b) => sum + b.priceCents, 0),
      next7: next7.length,
      next7Revenue: next7.reduce((sum, b) => sum + b.priceCents, 0),
      cancelled: list.filter((b) => b.status === 'cancelled').length,
      all: list.length,
      upcoming: list.filter((b) => b.date > today && b.status !== 'cancelled').length,
    };
  }, [bookings, today]);

  const list = useMemo(() => {
    const all = bookings ?? [];
    let out: Booking[];
    if (tab === 'today') out = all.filter((b) => b.date === today);
    else if (tab === 'cancelled') out = all.filter((b) => b.status === 'cancelled');
    else if (tab === 'upcoming') out = all.filter((b) => b.date > today && b.status !== 'cancelled');
    else out = all;
    return [...out].sort((a, b) => {
      const ka = `${a.date} ${a.time}`;
      const kb = `${b.date} ${b.time}`;
      return tab === 'upcoming' ? ka.localeCompare(kb) : kb.localeCompare(ka);
    });
  }, [bookings, tab, today]);

  function logout() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    navigate('/admin/login');
  }

  async function cancel(id: number) {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) {
      navigate('/admin/login');
      return;
    }
    const target = bookings?.find((b) => b.id === id);
    setBusyId(id);
    try {
      await api(`/api/admin/bookings/${id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
      setBookings((prev) =>
        prev
          ? prev.map((b) =>
              b.id === id
                ? {
                    ...b,
                    status: 'cancelled',
                    paymentStatus: b.paymentStatus === 'paid' ? 'refunded' : b.paymentStatus,
                    cancelReason: reason,
                  }
                : b
            )
          : prev
      );
      setConfirmId(null);
      setLive(`Rezerwacja ${target?.customerName ?? ''} o ${target?.time ?? ''} anulowana.`.replace('  ', ' '));
    } catch (e: any) {
      if (e?.status === 401) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        navigate('/admin/login');
        return;
      }
      setLive('Nie udało się anulować rezerwacji. Spróbuj ponownie.');
    } finally {
      setBusyId(null);
    }
  }

  function startCancel(id: number) {
    setConfirmId(id);
    setOpenId(id);
  }

  function tabCount(id: Tab): number {
    if (id === 'today') return counts.today;
    if (id === 'upcoming') return counts.upcoming;
    if (id === 'cancelled') return counts.cancelled;
    return counts.all;
  }

  return (
    <>
      <header className="admin-header">
        <div className="container header-inner">
          <Link to="/" className="brand">Bookly<span className="brand-dot">.</span></Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <span className="label" style={{ color: 'var(--faint)' }}>Panel</span>
            <button className="logout-btn" onClick={logout}>Wyloguj</button>
          </div>
        </div>
      </header>

      <main className="container admin-page">
        <div className="admin-title-row">
          <h1 className="display-2">Rezerwacje</h1>
          <span className="date label">{prettyDate(today)}</span>
        </div>

        <div className="kpis">
          <div className="kpi">
            <span className="k-label label">Dziś</span>
            <div className="k-value">
              {counts.today}
              <span className="unit">{plVisits(counts.today)} · {formatPln(counts.todayRevenue)}</span>
            </div>
          </div>
          <div className="kpi">
            <span className="k-label label">Najbliższe 7 dni</span>
            <div className="k-value">
              {counts.next7}
              <span className="unit">{plVisits(counts.next7)} · {formatPln(counts.next7Revenue)}</span>
            </div>
          </div>
          <div className="kpi">
            <span className="k-label label">Anulowane</span>
            <div className="k-value">
              {counts.cancelled}
              <span className="unit">{plVisits(counts.cancelled)}</span>
            </div>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Filtr rezerwacji">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={`tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              <span className="count">{tabCount(t.id)}</span>
            </button>
          ))}
        </div>

        {error && <div className="banner-error" style={{ marginTop: 24 }}>{error}</div>}

        {bookings === null && !error && (
          <div className="slots-loading" aria-hidden="true">
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton" />
          </div>
        )}

        {bookings && list.length === 0 && (
          <div className="empty-state">
            Brak rezerwacji w tym widoku.
            <div className="hint">Rezerwacje z kalendarza pojawią się tutaj automatycznie.</div>
          </div>
        )}

        {bookings && list.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="admin-table">
                <colgroup>
                  <col style={{ width: 110 }} />
                  <col style={{ width: 200 }} />
                  <col />
                  <col style={{ width: 110 }} />
                  <col style={{ width: 150 }} />
                  <col style={{ width: 180 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Godzina</th>
                    <th scope="col">Klient</th>
                    <th scope="col">Usługa</th>
                    <th scope="col">Zaliczka</th>
                    <th scope="col">Status</th>
                    <th scope="col" style={{ textAlign: 'right' }}>Akcja</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((b) => {
                    const open = openId === b.id;
                    const cancelling = confirmId === b.id;
                    return (
                      <Fragment key={b.id}>
                        <tr
                          className="row"
                          tabIndex={0}
                          aria-expanded={open}
                          onClick={() => setOpenId(open ? null : b.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setOpenId(open ? null : b.id);
                            }
                          }}
                        >
                          <td className="c-time">
                            {b.time}
                            <span className="c-date">{b.date.slice(8, 10)}.{b.date.slice(5, 7)}</span>
                          </td>
                          <td className="c-client">{b.customerName}</td>
                          <td className="c-service">{b.serviceName}</td>
                          <td className="c-deposit">{depositLabel(b)}</td>
                          <td><StatusChip booking={b} /></td>
                          <td className="c-action" onClick={(e) => e.stopPropagation()}>
                            {b.status === 'cancelled' ? (
                              <span className="c-deposit">—</span>
                            ) : cancelling ? (
                              <div className="actions-cell">
                                <button className="btn btn-ghost" onClick={() => setConfirmId(null)}>Nie</button>
                                <button
                                  className="btn btn-danger-outline"
                                  onClick={() => cancel(b.id)}
                                  disabled={busyId === b.id}
                                >
                                  {busyId === b.id ? 'Anuluję…' : 'Anuluj wizytę'}
                                </button>
                              </div>
                            ) : (
                              <div className="actions-cell">
                                <button
                                  className="cancel-link"
                                  aria-label={`Anuluj rezerwację: ${b.customerName}, ${b.date} ${b.time}`}
                                  onClick={() => startCancel(b.id)}
                                >
                                  Anuluj
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>

                        {open && (
                          <tr className="detail-row">
                            <td colSpan={6}>
                              <div className="detail-grid">
                                <div className="detail-list">
                                  <div>
                                    <span className="k">Klient</span>
                                    <span className="v">{b.customerName}</span>
                                  </div>
                                  <div>
                                    <span className="k">Telefon</span>
                                    <span className="v">{b.customerPhone}</span>
                                  </div>
                                  <div>
                                    <span className="k">E-mail</span>
                                    <span className="v">{b.customerEmail || '—'}</span>
                                  </div>
                                  <div>
                                    <span className="k">Kod rezerwacji</span>
                                    <span className="v">{b.code}</span>
                                  </div>
                                  <div>
                                    <span className="k">Termin</span>
                                    <span className="v">
                                      {prettyDate(b.date)}, {b.time}–{b.endTime} · {b.durationMin} min
                                    </span>
                                  </div>
                                  <div>
                                    <span className="k">Utworzono</span>
                                    <span className="v">{createdLabel(b.createdAt)}</span>
                                  </div>
                                  <div style={{ gridColumn: '1 / -1' }}>
                                    <span className="k">Uwagi</span>
                                    <span className="v">{b.notes || '—'}</span>
                                  </div>
                                  {b.cancelReason && (
                                    <div style={{ gridColumn: '1 / -1' }}>
                                      <span className="k">Powód anulowania</span>
                                      <span className="v">{b.cancelReason}</span>
                                    </div>
                                  )}
                                </div>

                                {b.status !== 'cancelled' && (
                                  <div className="detail-cancel">
                                    <label htmlFor={`reason-${b.id}`}>Powód anulowania</label>
                                    <select
                                      id={`reason-${b.id}`}
                                      className="select"
                                      value={reason}
                                      onChange={(e) => setReason(e.target.value)}
                                    >
                                      {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                                    </select>
                                    <span className="note">Termin wraca od razu do kalendarza.</span>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="admin-cards">
              {list.map((b) => {
                const cancelling = confirmId === b.id;
                return (
                  <div className="admin-card" key={b.id}>
                    <div className="top">
                      <span>{b.time} · {b.date.slice(8, 10)}.{b.date.slice(5, 7)}</span>
                      <StatusChip booking={b} />
                    </div>
                    <div>{b.customerName}</div>
                    <div className="svc">{b.serviceName}</div>
                    <div className="bottom">
                      <span className="c-deposit">{depositLabel(b)}</span>
                      {b.status !== 'cancelled' && (
                        cancelling ? (
                          <div className="actions-cell">
                            <button className="btn btn-ghost" onClick={() => setConfirmId(null)}>Nie</button>
                            <button
                              className="btn btn-danger-outline"
                              onClick={() => cancel(b.id)}
                              disabled={busyId === b.id}
                            >
                              {busyId === b.id ? 'Anuluję…' : 'Anuluj wizytę'}
                            </button>
                          </div>
                        ) : (
                          <button
                            className="cancel-link"
                            aria-label={`Anuluj rezerwację: ${b.customerName}, ${b.date} ${b.time}`}
                            onClick={() => startCancel(b.id)}
                          >
                            Anuluj
                          </button>
                        )
                      )}
                    </div>
                    {cancelling && (
                      <div className="detail-cancel">
                        <label htmlFor={`m-reason-${b.id}`}>Powód anulowania</label>
                        <select
                          id={`m-reason-${b.id}`}
                          className="select"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        >
                          {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <span className="note">Termin wraca od razu do kalendarza.</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      <div className="sr-only" aria-live="polite">{live}</div>
    </>
  );
}
