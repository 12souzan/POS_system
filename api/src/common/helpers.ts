export const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const round3 = (n: number) => Math.round(Number(n) * 1000) / 1000;

export function paymentStatus(paid: number, grand: number): 'pending' | 'partial' | 'paid' {
  if (grand <= 0.0001) return 'paid';
  if (paid <= 0) return 'pending';
  return paid + 0.0001 >= grand ? 'paid' : 'partial';
}

/** sr-20260131-142530 (same style as the old system) */
export function makeReference(prefix: string) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export const num = (v: any, d = 0) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));
