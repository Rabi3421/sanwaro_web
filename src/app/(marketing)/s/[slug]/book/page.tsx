import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { getCurrentUser } from '@/server/auth/session';
import { getPublicSalon } from '@/server/booking';
import { bookingDays } from '@/lib/slots';
import BookingFlow from './BookingFlow';

export const metadata: Metadata = { title: 'Book a time', robots: { index: false } };

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ services?: string; staff?: string; date?: string; time?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const salon = await getPublicSalon(slug);
  if (!salon) notFound();
  const user = await getCurrentUser();
  const days = bookingDays(salon.weeklyOff);
  const serviceIds = (sp.services ?? '')
    .split(',')
    .filter((id) => salon.services.some((s) => s.id === id));
  const staffId = salon.stylists.some((s) => s.id === sp.staff) ? sp.staff! : null;
  const date =
    days.find((d) => d.date === sp.date && !d.closed)?.date ??
    days.find((d) => !d.closed)?.date ??
    days[0].date;
  const time = sp.time && /^\d{1,4}$/.test(sp.time) && sp.date === date ? Number(sp.time) : null;

  return (
    <main className="min-h-screen bg-background px-5 pb-40 pt-24 md:px-8 md:pt-28">
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/s/${salon.slug}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <Icon name="ChevronLeftIcon" size={16} /> {salon.name}
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold text-foreground md:text-4xl">
          Book a time
        </h1>
        <p className="mt-1 text-muted-foreground">
          {salon.name} · {salon.city} · pay at the salon after your visit
        </p>
        {salon.stylists.length === 0 || salon.services.length === 0 ? (
          <p className="mt-8 rounded-2xl bg-muted px-5 py-4 text-muted-foreground">
            This salon doesn’t take online bookings yet. Visit during opening hours.
          </p>
        ) : (
          <BookingFlow
            salon={{ id: salon.id, slug: salon.slug, name: salon.name }}
            services={salon.services}
            stylists={salon.stylists}
            days={days}
            initial={{ serviceIds, staffId, date, time }}
            user={user ? { name: user.name } : null}
          />
        )}
      </div>
    </main>
  );
}
