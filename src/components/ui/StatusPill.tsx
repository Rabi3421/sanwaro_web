import React from 'react';
import Badge from '@/components/ui/Badge';
import { bookingStatusMeta } from '@/lib/booking-status';
import type { BookingStatus } from '@/types/partner';

interface StatusPillProps {
  status: BookingStatus;
  size?: 'sm' | 'md';
  className?: string;
}

/** Booking status badge with consistent label and colour everywhere. */
export default function StatusPill({ status, size = 'md', className }: StatusPillProps) {
  const meta = bookingStatusMeta[status];
  return (
    <Badge tone={meta.tone} dot size={size} className={className}>
      {meta.label}
    </Badge>
  );
}
