import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import DaySwitcher, { dayTitle, shiftDay } from '@/components/bookings/DaySwitcher';
import { requireMembership } from '@/server/auth/roles';
import { getBook, parseDate, todayIST } from '@/server/bookings';
import { bookingMenu } from '@/server/appointments';
import { cn } from '@/lib/cn';
import CalendarBoard, { type CalView } from './CalendarBoard';

export const metadata = { title: 'Calendar' };

const BASE = '/partner/dashboard/calendar';

/** Monday of the week a date falls in. */
function mondayOf(date: string) {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDay(date, -((d + 6) % 7));
}

const rangeTitle = (from: string, to: string) => {
  const f = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: 'UTC' }).format(
      new Date(`${d}T00:00:00Z`)
    );
  return `${f(from, { day: 'numeric', month: 'short' })} – ${f(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], BASE);
  const sp = await searchParams;
  const today = todayIST();
  const view: CalView = sp.view === 'week' ? 'week' : 'day';
  const date = parseDate(sp.date);
  const from = view === 'week' ? mondayOf(date) : date;
  const days = view === 'week' ? Array.from({ length: 7 }, (_, i) => shiftDay(from, i)) : [date];
  const to = days[days.length - 1];

  const [book, menu] = await Promise.all([
    getBook(membership.salonId, from, to),
    bookingMenu(membership.salonId),
  ]);
  const stylistFilter =
    view === 'week' && sp.stylist && book.stylists.some((s) => s.userId === sp.stylist)
      ? sp.stylist
      : null;

  const href = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const v = extra.view !== undefined ? extra.view : view;
    if (v === 'week') p.set('view', 'week');
    const d = extra.date !== undefined ? extra.date : date;
    if (d && d !== today) p.set('date', d);
    const st = extra.stylist !== undefined ? extra.stylist : stylistFilter;
    if (st && v === 'week') p.set('stylist', st);
    const s = p.toString();
    return `${BASE}${s ? `?${s}` : ''}`;
  };
  const navBtn =
    'flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary';
  const tab = (on: boolean) =>
    cn(
      'rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors',
      on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
    );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="CalendarDaysIcon" size={22} />
            </span>
            Calendar
          </h1>
          <p className="mt-1 text-muted-foreground">
            {view === 'week' ? rangeTitle(from, to) : dayTitle(date, today)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex rounded-xl border border-border bg-card p-1"
            role="group"
            aria-label="View"
          >
            <Link
              href={href({ view: 'day' })}
              className={tab(view === 'day')}
              aria-current={view === 'day' ? 'true' : undefined}
            >
              Day
            </Link>
            <Link
              href={href({ view: 'week' })}
              className={tab(view === 'week')}
              aria-current={view === 'week' ? 'true' : undefined}
            >
              Week
            </Link>
          </div>
          {view === 'day' ? (
            <DaySwitcher date={date} today={today} basePath={BASE} />
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href={href({ date: shiftDay(from, -7) })}
                aria-label="Previous week"
                className={navBtn}
              >
                <Icon name="ChevronLeftIcon" size={16} />
              </Link>
              <Link
                href={href({ date: shiftDay(from, 7) })}
                aria-label="Next week"
                className={navBtn}
              >
                <Icon name="ChevronRightIcon" size={16} />
              </Link>
              {!days.includes(today) && (
                <Link
                  href={href({ date: null })}
                  className="ml-1 text-sm font-semibold text-primary"
                >
                  This week
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {view === 'week' && book.stylists.length > 1 && (
        <nav aria-label="Stylist" className="mt-5 flex flex-wrap gap-2">
          {[{ userId: null as string | null, name: 'Everyone' }, ...book.stylists].map((s) => {
            const on = stylistFilter === s.userId;
            return (
              <Link
                key={s.userId ?? 'all'}
                href={href({ stylist: s.userId })}
                aria-current={on ? 'true' : undefined}
                className={cn(
                  'rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
                  on
                    ? 'border-primary bg-primary-soft text-primary-dark'
                    : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
                )}
              >
                {s.name}
              </Link>
            );
          })}
        </nav>
      )}

      <CalendarBoard
        view={view}
        date={date}
        today={today}
        days={days}
        book={book}
        menu={menu}
        stylistFilter={stylistFilter}
        readOnly={!!membership.viewOnly}
        openBook={sp.book === '1'}
      />
    </>
  );
}
