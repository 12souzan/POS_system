import { APP_TZ } from './db';

export const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const round3 = (n: number) => Math.round(Number(n) * 1000) / 1000;
export const num = (v: any, d = 0) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));

export function paymentStatus(paid: number, grand: number): 'pending' | 'partial' | 'paid' {
  if (grand <= 0.0001) return 'paid';
  if (paid <= 0) return 'pending';
  return paid + 0.0001 >= grand ? 'paid' : 'partial';
}

/** Current date-time in the shop's time zone: "2026-12-03 18:39:05" */
export function localNow(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: APP_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date());
}
/** Today in the shop's time zone: "2026-12-03" */
export const today = () => localNow().slice(0, 10);
export const isDate = (d?: string | null): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** sr-20260131-142530 (same style as the old system) */
export function makeReference(prefix: string) {
  return `${prefix}-${localNow().replace(/[-:]/g, '').replace(' ', '-')}`;
}

/** Payment dates come from <input type="date">; a past/future date is stored at noon of that day, today = now. */
export function paymentDate(d?: string): string | undefined {
  if (!isDate(d) || d === today()) return undefined;
  return `${d} 12:00:00`;
}
