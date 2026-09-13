import type { StaffColorIndex } from '@/types/partner';

/**
 * Calendar colour classes per staff member. Written out literally so Tailwind
 * can find them. Use `dot`/`bar` as accents and `soft` as a card background —
 * the colours are not meant for small text.
 */
export const staffColorClasses: Record<
  StaffColorIndex,
  { dot: string; bar: string; soft: string; ring: string }
> = {
  1: { dot: 'bg-staff-1', bar: 'border-l-staff-1', soft: 'bg-staff-1-soft', ring: 'ring-staff-1' },
  2: { dot: 'bg-staff-2', bar: 'border-l-staff-2', soft: 'bg-staff-2-soft', ring: 'ring-staff-2' },
  3: { dot: 'bg-staff-3', bar: 'border-l-staff-3', soft: 'bg-staff-3-soft', ring: 'ring-staff-3' },
  4: { dot: 'bg-staff-4', bar: 'border-l-staff-4', soft: 'bg-staff-4-soft', ring: 'ring-staff-4' },
  5: { dot: 'bg-staff-5', bar: 'border-l-staff-5', soft: 'bg-staff-5-soft', ring: 'ring-staff-5' },
  6: { dot: 'bg-staff-6', bar: 'border-l-staff-6', soft: 'bg-staff-6-soft', ring: 'ring-staff-6' },
};
