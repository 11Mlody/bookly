import { useEffect } from 'react';
import { usePath } from './router';
import Home from './pages/Home';
import Booking from './pages/Booking';
import Confirm from './pages/Confirm';
import AdminLogin from './pages/AdminLogin';
import Admin from './pages/Admin';

export default function App() {
  const path = usePath().split('?')[0];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  if (path === '/rezerwacja') return <Booking />;
  if (path === '/rezerwacja/potwierdzenie') return <Confirm />;
  if (path === '/admin/login') return <AdminLogin />;
  if (path === '/admin') return <Admin />;
  return <Home />;
}
