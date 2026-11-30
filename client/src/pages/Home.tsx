import { useEffect, useMemo, useRef, useState } from 'react';
import { api, dayNumber, formatPln, GROUP_LABELS, shortWeekday, slotGroup, type Service, type TodayDay } from '../api';
import { Link, navigate } from '../router';

export default function Home() {
  const [services, setServices] = useState<Service[]>([]);
  const [today, setToday] = useState<{ service: Service; days: TodayDay[] } | null>(null);
  const [activeDay, setActiveDay] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    api<{ services: Service[] }>('/api/services').then((d) => setServices(d.services)).catch(() => {});
    api<{ service: Service; days: TodayDay[] }>('/api/today').then(setToday).catch(() => {});
  }, []);

  // the mobile CTA only appears once the hero has left the viewport
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => setBarVisible(!entry.isIntersecting),
      { rootMargin: '-64px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const day = today?.days[activeDay];
  const groups = useMemo(() => {
    if (!day) return [];
    const out: Array<{ key: 'morning' | 'afternoon' | 'evening'; slots: string[] }> = [];
    for (const key of ['morning', 'afternoon', 'evening'] as const) {
      const slots = day.slots.filter((s) => slotGroup(s) === key).slice(0, 2);
      if (slots.length > 0) out.push({ key, slots });
    }
    return out;
  }, [day]);

  function pickSlot(date: string, time: string) {
    if (!today) return;
    navigate(`/rezerwacja?usluga=${today.service.id}&data=${date}&godzina=${time}`);
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">Bookly<span className="brand-dot">.</span></Link>
          <nav className="nav" aria-label="Nawigacja główna">
            <a href="#uslugi" className="label">Usługi</a>
            <a href="#jak-to-dziala" className="label">Jak to działa</a>
            <a href="#studio" className="label">Studio</a>
          </nav>
          <div className="header-actions">
            <Link to="/admin" className="panel-link label">Panel</Link>
            <button className="menu-btn" aria-label="Otwórz menu" onClick={() => setMenuOpen(true)}>Menu</button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="mobile-menu" role="dialog" aria-label="Menu">
          <div className="mobile-menu-head">
            <span className="brand">Bookly<span className="brand-dot">.</span></span>
            <button className="menu-btn" aria-label="Zamknij menu" onClick={() => setMenuOpen(false)}>Zamknij</button>
          </div>
          <nav>
            <a href="#uslugi" onClick={() => setMenuOpen(false)}>Usługi</a>
            <a href="#jak-to-dziala" onClick={() => setMenuOpen(false)}>Jak to działa</a>
            <a href="#studio" onClick={() => setMenuOpen(false)}>Studio</a>
            <a href="/admin" onClick={(e) => { e.preventDefault(); setMenuOpen(false); navigate('/admin'); }}>Panel</a>
          </nav>
          <div style={{ marginTop: 'auto', paddingBottom: '72px' }}>
            <Link to="/rezerwacja" className="btn btn-primary btn-block" onClick={() => setMenuOpen(false)}>Zarezerwuj wizytę</Link>
          </div>
        </div>
      )}

      <main>
        <section className="hero" ref={heroRef}>
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="label hero-eyebrow">Bookly · Rezerwacje online</p>
              <h1 className="display-1">Twoje krzesło.<br />Twój termin.</h1>
              <p className="hero-lead">
                Bookly zbiera usługę, termin i zaliczkę w jednym miejscu. Wybierasz wolny slot,
                reszta dzieje się sama — bez telefonów i DM-ów.
              </p>
              <div className="hero-ctas">
                <Link to="/rezerwacja" className="btn btn-primary">Zarezerwuj wizytę</Link>
              </div>
              <div className="hero-facts label">
                <span>45–75 min</span>
                <span className="sep" aria-hidden="true" />
                <span>Zaliczka 50 zł</span>
                <span className="sep" aria-hidden="true" />
                <span>anulowanie do 24 h</span>
              </div>
            </div>

            <aside className="slot-card" aria-label="Dostępne dziś">
              <div className="slot-card-head">
                <span className="label faint">Dostępne dziś</span>
                <span className="label faint">{today ? `${today.days.length} dni` : '—'}</span>
              </div>
              {today && today.days.length > 0 ? (
                <>
                  <div className="slot-card-days">
                    {today.days.map((d, i) => (
                      <button
                        key={d.date}
                        className="slot-day"
                        aria-pressed={i === activeDay}
                        onClick={() => setActiveDay(i)}
                      >
                        <span className="dow">{shortWeekday(d.date)}</span>
                        <span className="num">{dayNumber(d.date)}</span>
                      </button>
                    ))}
                  </div>
                  <div className="slot-card-groups">
                    {groups.map((g) => (
                      <div key={g.key}>
                        <p className="slot-group-label label">{GROUP_LABELS[g.key]}</p>
                        <div className="slot-card-grid">
                          {g.slots.map((t) => (
                            <button key={t} className="slot-mini" onClick={() => pickSlot(day!.date, t)}>{t}</button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="slot-card-foot">
                    <span className="price small">
                      od <strong>{formatPln(today.service.priceCents)}</strong> · {today.service.durationMin} min
                    </span>
                    <Link to={`/rezerwacja?usluga=${today.service.id}`} className="small">Wybierz termin →</Link>
                  </div>
                </>
              ) : (
                <p className="slot-card-empty">Terminy na najbliższe dni pojawią się tutaj.</p>
              )}
            </aside>
          </div>
        </section>

        <section className="section section--after-hero" id="uslugi" aria-labelledby="uslugi-title">
          <div className="container">
            <div className="section-head">
              <p className="section-eyebrow label"><span className="idx">01</span> /</p>
              <h2 className="display-2" id="uslugi-title">Usługi i cennik</h2>
              <p className="section-sub">Każda wizyta to jeden termin. Cena znana przed rezerwacją.</p>
            </div>
            <div className="service-list">
              {services.map((s, i) => (
                <Link key={s.id} to={`/rezerwacja?usluga=${s.id}`} className="service-row">
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  <span className="service-name">{s.name}</span>
                  <span className="service-dur">{s.durationMin} min</span>
                  <span className="service-price">{formatPln(s.priceCents)}</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
            <p className="service-list-foot label">Zaliczka 50 zł online, resztę płacisz na miejscu.</p>
          </div>
        </section>

        <section className="section" id="jak-to-dziala" aria-labelledby="jak-title">
          <div className="container">
            <div className="section-head">
              <p className="section-eyebrow label"><span className="idx">02</span> /</p>
              <h2 className="display-2" id="jak-title">Jak to działa</h2>
            </div>
            <ol className="steps-rail">
              <li className="step-card">
                <span className="step-num" aria-hidden="true">01</span>
                <div>
                  <h3 className="h-card">Wybierz usługę</h3>
                  <p className="small">Cztery pozycje, jasny czas i cena.</p>
                </div>
              </li>
              <li className="step-card">
                <span className="step-num" aria-hidden="true">02</span>
                <div>
                  <h3 className="h-card">Złap termin</h3>
                  <p className="small">Kalendarz pokazuje tylko realnie wolne sloty.</p>
                </div>
              </li>
              <li className="step-card">
                <span className="step-num" aria-hidden="true">03</span>
                <div>
                  <h3 className="h-card">Zapłać zaliczkę</h3>
                  <p className="small">Stripe, 50 zł. Reszta na miejscu.</p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="section" id="studio" aria-labelledby="studio-title">
          <div className="container">
            <div className="section-head">
              <p className="section-eyebrow label"><span className="idx">03</span> /</p>
              <h2 className="display-2" id="studio-title">Studio</h2>
            </div>
            <div className="studio-grid">
              <div className="studio-board">
                <div className="studio-board-top">
                  <span className="studio-board-wordmark">Bookly<span className="brand-dot">.</span></span>
                  <span className="studio-board-open label">otwarte</span>
                </div>
                <table className="hours-table studio-board-table">
                  <tbody>
                    <tr><td>Pon–Pt</td><td>9:00–19:00</td></tr>
                    <tr><td>Sob</td><td>9:00–15:00</td></tr>
                    <tr><td>Nd</td><td>zamknięte</td></tr>
                  </tbody>
                </table>
                <p className="studio-board-hours">
                  9–19
                  <small>pon–pt</small>
                </p>
              </div>
              <div>
                <p className="body muted">
                  Jeden fotel, jeden barber, zero pośpiechu. Rezerwacja online zajmuje mniej
                  czasu niż telefon — a termin widzisz od razu.
                </p>
                <div className="studio-meta">
                  <span>ul. Przykładowa 12, 20-001 Lublin</span>
                  <a href="tel:+48600000000">+48 600 000 000</a>
                  <span className="faint small">Dane przykładowe — projekt portfolio.</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-top">
            <div>
              <div className="footer-brand">Bookly<span className="brand-dot">.</span></div>
              <p className="footer-note">Demo projekt portfolio.<br />Płatności w trybie testowym Stripe.</p>
            </div>
            <div className="footer-links">
              <a href="#uslugi">Usługi</a>
              <Link to="/rezerwacja">Rezerwacja</Link>
              <Link to="/admin">Panel</Link>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© 2026 Bookly</span>
            <span>dane przykładowe · Stripe test mode</span>
          </div>
        </div>
      </footer>

      <div className={`mobile-bar ${barVisible ? 'is-visible' : ''}`}>
        <Link to="/rezerwacja" className="btn btn-primary btn-block">Zarezerwuj</Link>
      </div>
    </>
  );
}
