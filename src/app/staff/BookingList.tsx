import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { StaffBooking } from '@/server/staff-portal';

const STATUS: Record<string, { label: string; tone: string }> = {
  BOOKED: { label: 'Booked', tone: 'bg-primary-soft text-primary-dark' },
  CONFIRMED: { label: 'Booked', tone: 'bg-primary-soft text-primary-dark' },
  WAITING: { label: 'Arrived', tone: 'bg-warning-soft text-warning-foreground' },
  IN_SERVICE: { label: 'In the chair', tone: 'bg-warning-soft text-warning-foreground' },
  COMPLETED: { label: 'Done', tone: 'bg-success-soft text-success-foreground' },
  NO_SHOW: { label: 'No-show', tone: 'bg-danger-soft text-danger-foreground' },
};

const time = (d: Date) =>
  new Date(d).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Bookings as a simple list; client names open their card. */
export default function BookingList({
  rows,
  showStylist,
  empty,
}: {
  rows: StaffBooking[];
  showStylist: boolean;
  empty: string;
}) {
  if (!rows.length)
    return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((b) => {
        const s = STATUS[b.status] ?? { label: b.status, tone: 'bg-muted text-muted-foreground' };
        return (
          <li key={b.id} className="flex gap-4 py-3.5">
            <div className="w-20 shrink-0 text-sm">
              <p className="font-bold text-foreground">{time(b.startsAt)}</p>
              <p className="text-xs text-muted-foreground">to {time(b.endsAt)}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/staff/clients?id=${b.customerId}`}
                  className="font-semibold text-foreground hover:underline"
                >
                  {b.client}
                </Link>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', s.tone)}>
                  {s.label}
                </span>
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {b.services || 'Visit'}
                {showStylist && b.stylist ? ` · with ${b.stylist}` : ''}
                {b.phone ? ` · ${b.phone}` : ''}
              </p>
              {b.notes && (
                <p className="mt-1 line-clamp-2 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-foreground">
                  📝 {b.notes}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
