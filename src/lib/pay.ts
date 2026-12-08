/** Staff pay: shared between the server and the browser. */

export type PayType = 'COMMISSION' | 'SALARY' | 'SALARY_PLUS_COMMISSION';
export type PayoutKind = 'PAYMENT' | 'ADVANCE';
export type PayoutMode = 'CASH' | 'UPI' | 'BANK';

export const PAY_TYPES: { value: PayType; label: string; text: string }[] = [
  { value: 'COMMISSION', label: 'Commission', text: 'A share of every bill they serve.' },
  { value: 'SALARY', label: 'Monthly salary', text: 'A fixed amount each month.' },
  {
    value: 'SALARY_PLUS_COMMISSION',
    label: 'Salary + commission',
    text: 'A fixed amount plus a share of each bill.',
  },
];

export const PAYOUT_MODES: { value: PayoutMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK', label: 'Bank' },
];

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** "40% commission", "₹12,000/month", "₹8,000/month + 20%". */
export function payLabel(p: { payType: PayType; commissionPct: number; monthlySalary: number }) {
  if (p.payType === 'SALARY') return `${inr(p.monthlySalary)}/month`;
  if (p.payType === 'COMMISSION') return `${p.commissionPct}% commission`;
  return `${inr(p.monthlySalary)}/month + ${p.commissionPct}%`;
}

/** "2026-12" for a date in India time. */
export function monthKey(d: Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  })
    .format(d)
    .slice(0, 7);
}

/** Accepts "YYYY-MM"; anything else falls back to the current month. */
export function parseMonth(v: string | undefined | null): string {
  if (v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '2024-01') return v;
  return monthKey();
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * The salary owed for a month. Someone who joined or left during the month is paid
 * for the days they were on the team. Dates are "YYYY-MM-DD" in India time.
 */
export function salaryForMonth(
  monthlySalary: number,
  month: string,
  joinedOn: string,
  leftOn: string | null
) {
  if (monthlySalary <= 0) return { amount: 0, days: 0, totalDays: daysInMonth(month) };
  const total = daysInMonth(month);
  const first = `${month}-01`;
  const last = `${month}-${String(total).padStart(2, '0')}`;
  const from = joinedOn > first ? joinedOn : first;
  const to = leftOn && leftOn < last ? leftOn : last;
  if (from > to) return { amount: 0, days: 0, totalDays: total };
  const days = Number(to.slice(8, 10)) - Number(from.slice(8, 10)) + 1;
  const amount = days === total ? monthlySalary : Math.round((monthlySalary * days) / total);
  return { amount, days, totalDays: total };
}
