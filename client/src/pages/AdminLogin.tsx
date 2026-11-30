import { useState } from 'react';
import { ADMIN_TOKEN_KEY, api } from '../api';
import { Link, navigate } from '../router';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api<{ token: string }>('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      navigate('/admin');
    } catch (err: any) {
      setError(err?.status === 401 ? 'Nieprawidłowy e-mail lub hasło.' : 'Logowanie nie powiodło się. Spróbuj ponownie.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="booking-header">
        <div className="container header-inner">
          <Link to="/" className="brand">Bookly<span className="brand-dot">.</span></Link>
          <Link to="/" className="back-link">← Strona główna</Link>
        </div>
      </header>

      <main className="login-wrap">
        <div className="container login-grid">
          <div className="login-aside">
            <span className="label login-eyebrow">Panel właściciela</span>
            <h1 className="login-title">
              Zaloguj się<span className="brass">.</span>
            </h1>
            <dl className="login-facts">
              <div>
                <dt>Salon</dt>
                <dd>Bookly Barber · Lublin</dd>
              </div>
              <div>
                <dt>Godziny</dt>
                <dd className="mono">9–19, nd. zamknięte</dd>
              </div>
              <div>
                <dt>Dostęp</dt>
                <dd>Tylko właściciel i personel</dd>
              </div>
            </dl>
          </div>

          <div className="login-panel">
            <form className="login-form" onSubmit={submit}>
              {error && <div className="banner-error">{error}</div>}
              <div className="field">
                <label htmlFor="a-email">E-mail</label>
                <input
                  id="a-email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="a-pass">Hasło</label>
                <div className="password-wrap">
                  <input
                    id="a-pass"
                    className="input"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button type="button" className="show-pass" onClick={() => setShow((v) => !v)}>
                    {show ? 'Ukryj' : 'Pokaż'}
                  </button>
                </div>
              </div>
              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? 'Logowanie…' : 'Zaloguj'}
              </button>
            </form>
            <p className="login-foot">Demo portfolio — dane logowania w README.</p>
          </div>
        </div>
      </main>
    </>
  );
}
