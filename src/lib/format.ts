const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const number = new Intl.NumberFormat('en-IN');

/** "₹2,800" — or "₹1.2L" / "₹45K" with `compact`. Uses Indian digit grouping. */
export function formatINR(amount: number, options: { compact?: boolean } = {}): string {
  return (options.compact ? inrCompact : inr).format(amount);
}

/** "1,24,500" */
export function formatNumber(value: number): string {
  return number.format(value);
}

/** 0.083 → "8.3%", 0.5 → "50%" */
export function formatPercent(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits).replace(/\.0+$/, '')}%`;
}

/** 45 → "45 min", 60 → "1 hr", 75 → "1 hr 15 min" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

export type ChangeDirection = 'up' | 'down' | 'flat';

/** Relative change between two periods; `ratio` is null when there is no baseline. */
export function getChange(
  current: number,
  previous: number
): { ratio: number | null; direction: ChangeDirection } {
  if (previous === 0) {
    return { ratio: null, direction: current > 0 ? 'up' : 'flat' };
  }
  const ratio = (current - previous) / previous;
  const direction: ChangeDirection = Math.abs(ratio) < 0.005 ? 'flat' : ratio > 0 ? 'up' : 'down';
  return { ratio, direction };
}

/** "Riya Sharma" → "RS" */
export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
