// Small helpers shared by the event list, event detail and home screens.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseDay(s?: string): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "2027-04-15" → "15 Apr 2027". Unknown formats are returned unchanged. */
export function formatDate(s?: string, withYear = true): string {
  const d = parseDay(s);
  if (!d) return s || '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

/** Whole days from today until the date (0 = today, negative = past). null if unknown. */
export function daysUntil(s?: string): number | null {
  const d = parseDay(s);
  if (!d) return null;
  const t = new Date();
  const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

/** Fee the participant pays today, in rupees, and whether early bird applies (mirrors the server). */
export function currentFee(ev: any): { rupees: number; regular: number; earlyBird: boolean } {
  const regular = Math.round((ev?.fee || 0) / 100);
  const eb = Math.round((ev?.early_bird_fee || 0) / 100);
  const left = daysUntil(ev?.early_bird_deadline);
  if (eb > 0 && left !== null && left >= 0) return { rupees: eb, regular, earlyBird: true };
  return { rupees: regular, regular, earlyBird: false };
}

/** Short label for the apply deadline, or null if there is none. */
export function deadlineLabel(ev: any): { text: string; urgent: boolean } | null {
  if (ev?.status && ev.status !== 'open') return { text: 'Applications closed', urgent: false };
  const left = daysUntil(ev?.application_deadline);
  if (left === null) return null;
  if (left < 0) return { text: 'Applications closed', urgent: false };
  if (left === 0) return { text: 'Last day to apply', urgent: true };
  if (left === 1) return { text: '1 day left to apply', urgent: true };
  return { text: `${left} days left to apply`, urgent: left <= 7 };
}

export function isOpen(ev: any): boolean {
  if (ev?.status && ev.status !== 'open') return false;
  const left = daysUntil(ev?.application_deadline);
  return left === null || left >= 0;
}
