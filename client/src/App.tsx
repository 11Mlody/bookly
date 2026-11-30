import { useEffect, useState } from 'react';
import Home from './pages/Home';
import Admin from './pages/Admin';
import Success from './pages/Success';

function useHashRoute(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.replace(/^#\/?/, '');
}

export default function App() {
  const route = useHashRoute();
  if (route.startsWith('admin')) return <Admin />;
  if (route.startsWith('success')) return <Success />;
  return <Home />;
}
