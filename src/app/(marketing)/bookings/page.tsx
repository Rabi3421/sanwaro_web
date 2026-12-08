import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { requireUser } from '@/server/auth/session';
import { isUpcoming, listMyBookings, type MyBooking } from '@/server/booking';
import BookingStatus from './BookingStatus';

export const metadata: Metadata = { title: 'My bookings', robots: { index: false } };

const when = (b: MyBooking) =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(b.startsAt);

export default async function MyBookingsPage() {
  const user = await requireUser('/bookings');
  const all = await listMyBookings(user);
  const upcoming = all.filter(isUpcoming).reverse();
  const past = all.filter((b) => !isUpcoming(b));

  return (
    <main className="min-h-screen bg-background px-5 pb-24 pt-24 md:px-8 md:pt-28">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              My bookings
            </h1>
            <p className="mt-1 text-muted-foreground">
              Your booked times and past visits at any Sanwaro salon.
            </p>
          </div>
          <Link
            href="/salons"
            className="btn-primary flex h-11 items-center gap-2 rounded-full px-5 text-sm"
          >
            <Icon name="PlusIcon" size={16} /> Book a salon
          </Link>
        </div>

        <h2 className="mt-10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Coming up ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-border bg-card px-5 py-8 text-center text-muted-foreground">
            Nothing booked.{' '}
            <Link href="/salons" className="font-semibold text-primary hover:text-primary-dark">
              Find a salon near you
            </Link>
          </p>
        ) : (
          <List items={upcoming} />
        )}

        {past.length > 0 && (
          <>
            <h2 className="mt-10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Past visits
            </h2>
            <List items={past} past />
          </>
        )}
      </div>
    </main>
  );
}

function List({ items, past }: { items: MyBooking[]; past?: boolean }) {
  return (
    <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {items.map((b) => (
        <li key={b.id}>
          <Link
            href={`/bookings/${b.id}`}
            className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-secondary"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-foreground">{b.salonName}</p>
              <p className="truncate text-sm text-muted-foreground">
                {when(b)} · {b.services.join(', ')}
                {b.stylist && ` · ${b.stylist}`}
              </p>
            </div>
            <span className="hidden font-semibold tabular-nums text-foreground sm:block">
              ₹{b.billTotal ?? b.price}
            </span>
            <BookingStatus status={b.status} source={b.source} past={past} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
