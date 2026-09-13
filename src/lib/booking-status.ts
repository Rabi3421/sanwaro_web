import type { BookingStatus } from '@/types/partner';

export type StatusTone = 'warning' | 'success' | 'neutral' | 'danger' | 'noshow';

export const bookingStatusMeta: Record<
  BookingStatus,
  { label: string; tone: StatusTone; description: string }
> = {
  requested: {
    label: 'Requested',
    tone: 'warning',
    description: 'Waiting for the salon to accept',
  },
  confirmed: { label: 'Confirmed', tone: 'success', description: 'Accepted and scheduled' },
  completed: { label: 'Completed', tone: 'neutral', description: 'Service delivered' },
  cancelled: { label: 'Cancelled', tone: 'danger', description: 'Cancelled before the visit' },
  'no-show': { label: 'No-show', tone: 'noshow', description: 'Customer did not arrive' },
};

/** Order used for booking tabs and filters. */
export const bookingStatusOrder: BookingStatus[] = [
  'requested',
  'confirmed',
  'completed',
  'cancelled',
  'no-show',
];
