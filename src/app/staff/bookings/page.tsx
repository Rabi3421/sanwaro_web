import Link from 'next/link';
import Card from '@/components/ui/Card';
import { staffBookings } from '@/server/staff-portal';
import { addDays, istToday, shortDay } from '@/lib/slots';
import { cn } from '@/lib/cn';
import StaffShell from '../StaffShell';
import BookingList from '../BookingList';
import { requireStaff } from '../guard';

export const metadata = { title: 'Bookings' };

const RANGES = [
  { days: 7, label: 'Next 7 days' },
  { days: 14, label: 'Next 14 days' },
  { days: 30, label: 'Next 30 days' },
];

export default async function StaffBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { membership, memberships, viewer, frontDesk } = await requireStaff('/staff/bookings');
  const want = (await searchParams).days;
  const days = RANGES.find((r) => String(r.days) === want)?.days ?? 7;
  const today = istToday();
  const rows = await staffBookings(viewer, today, days);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(r.startsAt);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }

  return (
    <StaffShell
      frontDesk={frontDesk}
      salonName={membership.salonName}
      who={frontDesk ? 'Front desk' : 'Bookings'}
      canSwitch={memberships.length > 1}
      wide={frontDesk}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold text-foreground">
          {frontDesk ? 'All bookings' : 'Your bookings'}
        </h1>
        <div className="flex gap-1">
          {RANGES.map((r) => (
            <Link
              key={r.days}
              href={`/staff/bookings?days=${r.days}`}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-bold',
                days === r.days
                  ? 'bg-primary-soft text-primary-dark'
                  : 'text-muted-foreground hover:bg-muted'
              )}
            >
              {r.label}
            </Link>
          ))}
        </div>
      </div>
      {byDay.size === 0 ? (
        <Card className="mt-6">
          <p className="py-6 text-center text-sm text-muted-foreground">
            {frontDesk
              ? 'No bookings in this period.'
              : 'No bookings for you in this period. Walk-ins show on Today.'}
          </p>
        </Card>
      ) : (
        [...byDay.entries()].map(([day, list]) => (
          <Card key={day} className="mt-6">
            <h2 className="font-display text-lg font-semibold text-foreground">
              {day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : shortDay(day)}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {list.length} booking{list.length === 1 ? '' : 's'}
              </span>
            </h2>
            <BookingList rows={list} showStylist={frontDesk} empty="" />
          </Card>
        ))
      )}
    </StaffShell>
  );
}
