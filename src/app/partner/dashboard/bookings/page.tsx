import Link from 'next/link';
import Badge, { type BadgeTone } from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import EmptyState from '@/components/ui/EmptyState';
import DaySwitcher, { dayTitle } from '@/components/bookings/DaySwitcher';
import { requireMembership } from '@/server/auth/roles';
import { getDayBook, parseDate, todayIST, type DayVisit } from '@/server/bookings';
import { formatPhone } from '@/server/phone';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';

export const metadata = { title: 'Bookings' };

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  BOOKED: { label: 'Booked', tone: 'primary' },
  CONFIRMED: { label: 'Confirmed', tone: 'primary' },
  WAITING: { label: 'Waiting', tone: 'warning' },
  IN_SERVICE: { label: 'In the chair', tone: 'gold' },
  COMPLETED: { label: 'Done', tone: 'success' },
  CANCELLED: { label: 'Left', tone: 'neutral' },
  NO_SHOW: { label: 'No-show', tone: 'danger' },
};
const SOURCE: Record<string, string> = { WALK_IN: 'Walk-in', APP: 'Online', PHONE: 'Phone' };

const FILTERS = [
  { value: '', label: 'All', match: () => true },
  {
    value: 'upcoming',
    label: 'Upcoming',
    match: (v: DayVisit) => ['BOOKED', 'CONFIRMED', 'WAITING'].includes(v.status),
  },
  { value: 'now', label: 'In the chair', match: (v: DayVisit) => v.status === 'IN_SERVICE' },
  { value: 'done', label: 'Done', match: (v: DayVisit) => v.status === 'COMPLETED' },
  {
    value: 'missed',
    label: 'Cancelled / no-show',
    match: (v: DayVisit) => v.status === 'CANCELLED' || v.status === 'NO_SHOW',
  },
];

const clock = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; show?: string; stylist?: string }>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/bookings');
  const sp = await searchParams;
  const today = todayIST();
  const date = parseDate(sp.date);
  const book = await getDayBook(membership.salonId, date);
  const filter = FILTERS.find((f) => f.value === (sp.show ?? '')) ?? FILTERS[0];
  const stylist = book.stylists.find((s) => s.userId === sp.stylist) ?? null;
  const visits = book.visits.filter(
    (v) => filter.match(v) && (!stylist || v.stylistId === stylist.userId)
  );
  const billed = book.visits.reduce((a, v) => a + (v.billTotal ?? 0), 0);

  const href = (extra: { show?: string; stylist?: string | null }) => {
    const p = new URLSearchParams();
    if (date !== today) p.set('date', date);
    const show = extra.show ?? filter.value;
    const sty = extra.stylist === undefined ? stylist?.userId : extra.stylist;
    if (show) p.set('show', show);
    if (sty) p.set('stylist', sty);
    const s = p.toString();
    return `/partner/dashboard/bookings${s ? `?${s}` : ''}`;
  };
  const chip = (on: boolean) =>
    cn(
      'rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
      on
        ? 'border-primary bg-primary-soft text-primary-dark'
        : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
    );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Bookings</h1>
          <p className="mt-1 text-muted-foreground">{dayTitle(date, today)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DaySwitcher
            date={date}
            today={today}
            basePath="/partner/dashboard/bookings"
            keep={{ show: filter.value || undefined, stylist: stylist?.userId }}
          />
          {!membership.viewOnly && (
            <Link
              href={`/partner/dashboard/calendar?book=1${date > today ? `&date=${date}` : ''}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary-dark"
            >
              <Icon name="PlusIcon" size={16} /> Book
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span>
          <span className="font-bold text-foreground">{book.visits.length}</span> visits
        </span>
        <span>
          <span className="font-bold text-foreground">
            {book.visits.filter((v) => v.status === 'COMPLETED').length}
          </span>{' '}
          done
        </span>
        <span>
          <span className="font-bold text-foreground">{inr(billed)}</span> billed
        </span>
        {book.closedToday && <Badge tone="neutral">Weekly off day</Badge>}
        <Link
          href={`/partner/dashboard/calendar${date !== today ? `?date=${date}` : ''}`}
          className="ml-auto font-semibold text-primary"
        >
          See on calendar →
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link key={f.value} href={href({ show: f.value })} className={chip(f === filter)}>
            {f.label}
          </Link>
        ))}
        {book.stylists.length > 1 && (
          <>
            <span className="mx-1 w-px self-stretch bg-border" />
            <Link href={href({ stylist: null })} className={chip(!stylist)}>
              Everyone
            </Link>
            {book.stylists.map((s) => (
              <Link
                key={s.userId}
                href={href({ stylist: s.userId })}
                className={chip(stylist?.userId === s.userId)}
              >
                {s.name}
              </Link>
            ))}
          </>
        )}
      </div>

      {visits.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            icon="ClipboardDocumentListIcon"
            title={book.visits.length ? 'Nothing matches' : 'No visits on this day'}
            description={
              book.visits.length
                ? 'Try another filter.'
                : 'Walk-ins added at the desk and bookings from the app show up here.'
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Time</th>
                <th className="px-3 py-3 font-semibold">Customer</th>
                <th className="px-3 py-3 font-semibold">Services</th>
                <th className="px-3 py-3 font-semibold">Stylist</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visits.map((v) => {
                const st =
                  v.status === 'CANCELLED' && v.source !== 'WALK_IN'
                    ? { label: 'Cancelled', tone: 'neutral' as BadgeTone }
                    : (STATUS[v.status] ?? { label: v.status, tone: 'neutral' as BadgeTone });
                const named = v.customerPhone || v.customerName !== 'Walk-in';
                return (
                  <tr key={v.id}>
                    <td className="px-5 py-3 align-top">
                      <p className="font-semibold tabular-nums text-foreground">{clock(v.start)}</p>
                      <p className="text-xs text-muted-foreground">
                        {SOURCE[v.source] ?? v.source}
                        {v.token !== null && <> · #{v.token}</>}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {v.customerPhone ? (
                        <Link
                          href={`/partner/dashboard/customers?id=${v.customerId}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {v.customerName}
                        </Link>
                      ) : (
                        <p className={cn('font-semibold', !named && 'text-muted-foreground')}>
                          {v.customerName}
                        </p>
                      )}
                      {v.customerPhone && (
                        <p className="text-xs text-muted-foreground">
                          {formatPhone(v.customerPhone)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top text-foreground">
                      {v.services.join(', ') || '—'}
                      <p className="text-xs text-muted-foreground">{v.durationMin} min</p>
                      {v.note && (
                        <p className="mt-1 text-xs italic text-muted-foreground">“{v.note}”</p>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top text-foreground">
                      {v.stylist?.split(' ')[0] ?? (
                        <span className="text-muted-foreground">Anyone</span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </td>
                    <td className="px-5 py-3 text-right align-top tabular-nums">
                      {v.billTotal !== null ? (
                        <>
                          <p className="font-semibold text-foreground">{inr(v.billTotal)}</p>
                          <p className="text-xs text-muted-foreground">{v.billMode}</p>
                        </>
                      ) : (
                        <p className="text-muted-foreground">{inr(v.price)}</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
