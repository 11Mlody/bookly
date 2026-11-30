// Time helpers. Slot times are wall-clock times in Europe/Warsaw;
// the database stores UTC instants.

export const TZ = 'Europe/Warsaw';
// Per-weekday business hours (JS getDay: 0=Sun .. 6=Sat). null = closed.
export const HOURS: Record<number, { open: string; close: string } | null> = {
  0: null,                          // Sunday — closed
  1: { open: '09:00', close: '19:00' }, // Monday
  2: { open: '09:00', close: '19:00' },
  3: { open: '09:00', close: '19:00' },
  4: { open: '09:00', close: '19:00' },
  5: { open: '09:00', close: '19:00' },
  6: { open: '09:00', close: '15:00' }, // Saturday
};
export const SLOT_STEP_MIN = 30;
export const BOOKING_WINDOW_DAYS = 60;
// A booking must start at least this far in the future.
export const LEAD_TIME_MIN = 120;

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidDateStr(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T12:00:00Z'));
}

export function isValidTimeStr(s: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(s);
  return !!m && Number(m[1]) < 24 && Number(m[2]) < 60;
}

/** Weekday (0=Sun..6=Sat) of a YYYY-MM-DD date in Europe/Warsaw. */
export function warsawWeekday(dateStr: string): number {
  // Noon UTC is always the same calendar day in Warsaw (UTC+1/+2).
  return new Date(dateStr + 'T12:00:00Z').getUTCDay();
}

export function isBusinessDay(dateStr: string): boolean {
  return HOURS[warsawWeekday(dateStr)] !== null;
}

/** Today's date in Europe/Warsaw as YYYY-MM-DD. */
export function todayStr(now: Date = new Date()): string {
  return utcToWarsawParts(now).date;
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

/** Convert a Warsaw wall-clock date+time to a UTC instant. */
export function warsawToUtc(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wallAsUtc;
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute));
    const diff = wallAsUtc - asUtc;
    if (diff === 0) break;
    utc += diff;
  }
  return new Date(utc);
}

/** Convert a UTC instant to Warsaw wall-clock parts. */
export function utcToWarsawParts(d: Date | string | number): { date: string; time: string; iso: string } {
  const date = new Date(d);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${pad(Number(parts.hour) % 24)}:${parts.minute}`,
    iso: date.toISOString(),
  };
}

export interface Slot {
  time: string;       // HH:MM Warsaw wall clock
  startUtc: string;   // ISO
}

/** Generate candidate slot start times for a service on a given date. */
export function candidateSlots(dateStr: string, durationMin: number): Slot[] {
  const hours = HOURS[warsawWeekday(dateStr)];
  if (!hours) return [];
  const open = timeToMinutes(hours.open);
  const close = timeToMinutes(hours.close);
  const slots: Slot[] = [];
  for (let start = open; start + durationMin <= close; start += SLOT_STEP_MIN) {
    const time = minutesToTime(start);
    slots.push({ time, startUtc: warsawToUtc(dateStr, time).toISOString() });
  }
  return slots;
}
