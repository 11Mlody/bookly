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
          <Link to="/" className="back-link">← Strona główna</Link>
          <Link to="/" className="brand">Bookly<span className="brand-dot">.</span></Link>
          <span />
        </div>
      </header>

      <main className="login-wrap">
        <div className="login-card">
          <div className="login-brand">Bookly<span className="brass">.</span></div>
          <div className="login-sub label">Panel właściciela</div>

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

          <Link to="/" className="login-back">← Wróć na stronę</Link>
        </div>
      </main>
    </>
  );
}
