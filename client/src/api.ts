export interface Service {
  id: number;
  name: string;
  description: string;
  durationMin: number;
  priceCents: number;
  depositCents: number;
}

export interface BookingView {
  id: number;
  serviceName: string;
  date: string;
  time: string;
  endTime: string;
  durationMin: number;
  priceCents: number;
  depositCents: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  status: string;
  paymentStatus: string;
}

export function formatPln(cents: number): string {
  return `${(cents / 100).toFixed(2)} zł`;
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error || `Błąd ${res.status}`);
  return data as T;
}

// --- Warsaw date helpers (must match the server's Europe/Warsaw logic) ---
const TZ = 'Europe/Warsaw';

export function warsawToday(): string {
  return warsawDateOf(new Date());
}

export function warsawDateOf(d: Date): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(d);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

const PL_DAYS = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const PL_MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

export function weekdayOf(dateStr: string): number {
  return new Date(dateStr + 'T12:00:00Z').getUTCDay();
}

export function prettyDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${PL_DAYS[weekdayOf(dateStr)]}, ${d} ${PL_MONTHS[m - 1]} ${y}`;
}
