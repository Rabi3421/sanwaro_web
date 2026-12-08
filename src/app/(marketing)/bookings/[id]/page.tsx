import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { requireUser } from '@/server/auth/session';
import { getMyBooking, isUpcoming } from '@/server/booking';
import { formatPhone } from '@/server/phone';
import { directionsUrl } from '@/components/booking/labels';
import BookingStatus from '../BookingStatus';
import CancelButton from './CancelButton';

export const metadata: Metadata = { title: 'Booking', robots: { index: false } };

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'Asia/Kolkata' }).format(d);
const gcal = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const user = await requireUser(`/bookings/${id}`);
  const b = await getMyBooking(user, id);
  if (!b) notFound();
  const upcoming = isUpcoming(b);
  const day = fmt(b.startsAt, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = fmt(b.startsAt, { hour: 'numeric', minute: '2-digit' });
  const address = [b.address, b.city].filter(Boolean).join(', ');
  const calendar =
    'https://calendar.google.com/calendar/render?' +
    new URLSearchParams({
      action: 'TEMPLATE',
      text: `${b.services.join(', ')} at ${b.salonName}`,
      dates: `${gcal(b.startsAt)}/${gcal(b.endsAt)}`,
      location: address,
      details: `Booked on Sanwaro${b.stylist ? ` with ${b.stylist}` : ''}.`,
    });

  return (
    <main className="min-h-screen bg-background px-5 pb-24 pt-24 md:px-8 md:pt-28">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <Icon name="ChevronLeftIcon" size={16} /> My bookings
        </Link>

        {isNew && upcoming && (
          <div
            role="status"
            className="mt-4 flex items-start gap-3 rounded-2xl bg-success-soft px-5 py-4 text-success-foreground"
          >
            <Icon name="CheckCircleIcon" size={22} className="mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold">You’re booked!</p>
              <p className="text-sm">
                We’ve sent the details to your phone. The salon has been told.
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-card md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-muted-foreground">{day}</p>
              <p className="font-display text-4xl font-semibold text-foreground">{time}</p>
            </div>
            <BookingStatus status={b.status} source={b.source} past={!upcoming} />
          </div>

          <dl className="mt-6 grid grid-cols-[auto,1fr] gap-x-6 gap-y-3 border-t border-border pt-5 text-sm">
            <dt className="text-muted-foreground">Salon</dt>
            <dd className="font-semibold text-foreground">
              {b.salonStatus === 'ACTIVE' ? (
                <Link href={`/s/${b.salonSlug}`} className="hover:text-primary">
                  {b.salonName}
                </Link>
              ) : (
                b.salonName
              )}
            </dd>
            <dt className="text-muted-foreground">Services</dt>
            <dd className="font-semibold text-foreground">{b.services.join(', ')}</dd>
            <dt className="text-muted-foreground">Stylist</dt>
            <dd className="font-semibold text-foreground">{b.stylist ?? 'First free stylist'}</dd>
            <dt className="text-muted-foreground">Time</dt>
            <dd className="font-semibold text-foreground">About {b.durationMin} min</dd>
            <dt className="text-muted-foreground">{b.billTotal != null ? 'Paid' : 'Price'}</dt>
            <dd className="font-semibold text-foreground">
              ₹{b.billTotal ?? b.price}
              {b.billTotal == null && (
                <span className="font-normal text-muted-foreground"> · pay at the salon</span>
              )}
            </dd>
            {b.note && (
              <>
                <dt className="text-muted-foreground">Your note</dt>
                <dd className="text-foreground">{b.note}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Address</dt>
            <dd className="text-foreground">{address}</dd>
          </dl>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
            <a
              href={directionsUrl(b.lat, b.lng, address)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:border-primary"
            >
              <Icon name="MapPinIcon" size={16} /> Directions
            </a>
            {b.salonPhone && (
              <a
                href={`tel:${b.salonPhone}`}
                className="flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:border-primary"
              >
                <Icon name="PhoneIcon" size={16} /> Call {formatPhone(b.salonPhone)}
              </a>
            )}
            {upcoming && (
              <a
                href={calendar}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:border-primary"
              >
                <Icon name="CalendarDaysIcon" size={16} /> Add to calendar
              </a>
            )}
            {b.receiptCode && (
              <Link
                href={`/r/${b.receiptCode}`}
                className="flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:border-primary"
              >
                <Icon name="ReceiptPercentIcon" size={16} /> Receipt
              </Link>
            )}
            {upcoming && <CancelButton id={b.id} when={`${day} at ${time}`} />}
          </div>
        </div>

        {!upcoming && b.salonStatus === 'ACTIVE' && (
          <Link
            href={`/s/${b.salonSlug}/book`}
            className="btn-primary mt-6 inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm"
          >
            <Icon name="ArrowPathIcon" size={16} /> Book again
          </Link>
        )}
      </div>
    </main>
  );
}
