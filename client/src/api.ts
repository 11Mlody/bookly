export interface Service {
  id: number;
  name: string;
  description: string;
  durationMin: number;
  priceCents: number;
  depositCents: number;
}

export interface Booking {
  id: number;
  code: string;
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
  notes?: string | null;
  status: string;
  paymentStatus: string;
  cancelReason?: string | null;
  createdAt?: string;
}

export interface TodayDay {
  date: string;
  weekday: number;
  slots: string[];
}

export interface Config {
  bookingWindowDays: number;
  payments: 'stripe' | 'demo';
  publishableKey: string;
  currency: string;
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as any).error || `HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }
  return data as T;
}

const PLN = new Intl.NumberFormat('pl-PL', {
  style: 'currency',
  currency: 'PLN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatPln(cents: number): string {
  return PLN.format(cents / 100);
}

/** Polish plural for the word "wizyta". */
export function plVisits(n: number): string {
  if (n === 1) return 'wizyta';
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'wizyty';
  return 'wizyt';
}

/** Where the admin session token lives (localStorage). */
export const ADMIN_TOKEN_KEY = 'bookly_admin_token';

const TZ = 'Europe/Warsaw';

export function warsawToday(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(new Date());
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function weekdayOf(dateStr: string): number {
  return new Date(dateStr + 'T12:00:00Z').getUTCDay();
}

const WEEKDAYS_LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const WEEKDAYS_SHORT = ['Nd', 'Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob'];
const MONTHS_GENITIVE = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MONTHS_NOMINATIVE = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];

export function prettyDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${WEEKDAYS_LONG[weekdayOf(dateStr)]}, ${d} ${MONTHS_GENITIVE[m - 1]} ${y}`;
}

export function shortWeekday(dateStr: string): string {
  return WEEKDAYS_SHORT[weekdayOf(dateStr)];
}

export function dayNumber(dateStr: string): string {
  return String(Number(dateStr.split('-')[2]));
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS_NOMINATIVE[m - 1]} ${y}`;
}

export function monthOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Calendar cells for a month (weeks start Monday); blanks are null. */
export function monthCells(month: string): Array<{ date: string; day: number } | null> {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: Array<{ date: string; day: number } | null> = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: `${month}-${String(d).padStart(2, '0')}`, day: d });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function slotGroup(time: string): 'morning' | 'afternoon' | 'evening' {
  const h = Number(time.split(':')[0]);
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export const GROUP_LABELS: Record<'morning' | 'afternoon' | 'evening', string> = {
  morning: 'Rano',
  afternoon: 'Popołudnie',
  evening: 'Wieczór',
};
