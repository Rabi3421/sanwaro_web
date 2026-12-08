import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import DaySwitcher, { dayTitle } from '@/components/bookings/DaySwitcher';
import { requireMembership } from '@/server/auth/roles';
import { getDayBook, parseDate, todayIST, type DayVisit } from '@/server/bookings';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';

export const metadata = { title: 'Calendar' };

const PX_PER_MIN = 1.6;
/** Statuses that occupy a chair at a known time. Waiting walk-ins have no time yet. */
const ON_CALENDAR = ['BOOKED', 'CONFIRMED', 'IN_SERVICE', 'COMPLETED'];

const STYLE: Record<string, string> = {
  BOOKED: 'border-primary bg-card text-foreground border-dashed',
  CONFIRMED: 'border-primary bg-card text-foreground border-dashed',
  IN_SERVICE: 'border-gold bg-cream text-foreground',
  COMPLETED: 'border-success bg-success-soft text-foreground',
};

/** Minutes since midnight, India time. */
function istMinutes(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}
const hhmmToMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const hourLabel = (m: number) => {
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
};
const clockOf = (m: number) => {
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')}`;
};

interface Block {
  v: DayVisit;
  from: number;
  to: number;
  lane: number;
  lanes: number;
}

/** Visits that overlap in one column sit side by side instead of on top of each other. */
function layLanes(blocks: Block[]) {
  const sorted = [...blocks].sort((a, b) => a.from - b.from || a.to - b.to);
  let group: Block[] = [];
  let groupEnd = -1;
  const flush = () => {
    const ends: number[] = [];
    for (const b of group) {
      let lane = ends.findIndex((e) => e <= b.from);
      if (lane === -1) lane = ends.length;
      ends[lane] = b.to;
      b.lane = lane;
    }
    for (const b of group) b.lanes = ends.length;
    group = [];
  };
  for (const b of sorted) {
    if (group.length && b.from >= groupEnd) flush();
    group.push(b);
    groupEnd = Math.max(groupEnd, b.to);
  }
  flush();
  return sorted;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/calendar');
  const today = todayIST();
  const date = parseDate((await searchParams).date);
  const book = await getDayBook(membership.salonId, date);

  const blocks: Block[] = book.visits
    .filter((v) => ON_CALENDAR.includes(v.status))
    .map((v) => {
      const from = istMinutes(v.start);
      const to = Math.max(from + 10, istMinutes(v.end) || from + v.durationMin);
      return { v, from, to, lane: 0, lanes: 1 };
    });
  const waiting = book.visits.filter((v) => v.status === 'WAITING').length;
  const missed = book.visits.filter(
    (v) => v.status === 'CANCELLED' || v.status === 'NO_SHOW'
  ).length;

  const open = hhmmToMin(book.opensAt);
  const close = hhmmToMin(book.closesAt);
  const start = Math.floor(Math.min(open, ...blocks.map((b) => b.from)) / 60) * 60;
  const end = Math.ceil(Math.max(close, ...blocks.map((b) => b.to)) / 60) * 60;
  const height = (end - start) * PX_PER_MIN;
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const nowMin = date === today ? istMinutes(new Date()) : null;

  const columns = [
    ...book.stylists.map((s) => ({ id: s.userId as string | null, name: s.name })),
    ...(blocks.some((b) => !b.v.stylistId) ? [{ id: null, name: 'Not assigned' }] : []),
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Calendar</h1>
          <p className="mt-1 text-muted-foreground">{dayTitle(date, today)}</p>
        </div>
        <DaySwitcher date={date} today={today} basePath="/partner/dashboard/calendar" />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
        <Legend className="border-success bg-success-soft" label="Done" />
        <Legend className="border-gold bg-cream" label="In the chair" />
        <Legend className="border-dashed border-primary bg-card" label="Booked" />
        {waiting > 0 && <Badge tone="warning">{waiting} waiting in the queue</Badge>}
        {missed > 0 && <Badge tone="neutral">{missed} left / no-show</Badge>}
        {book.closedToday && <Badge tone="neutral">Weekly off day</Badge>}
        <Link
          href={`/partner/dashboard/bookings${date !== today ? `?date=${date}` : ''}`}
          className="ml-auto font-semibold text-primary"
        >
          See as list →
        </Link>
      </div>

      {columns.length === 0 ? (
        <Card className="mt-6">
          <p className="text-sm text-muted-foreground">
            No stylists are taking customers yet. Add stylists on the{' '}
            <Link href="/partner/dashboard/staff" className="font-semibold text-primary">
              Staff
            </Link>{' '}
            page.
          </p>
        </Card>
      ) : (
        <Card padding="none" className="mt-6 overflow-x-auto">
          <div style={{ minWidth: 72 + columns.length * 180 }}>
            <div className="sticky top-0 z-10 flex border-b border-border bg-card">
              <div className="w-[72px] flex-shrink-0" />
              {columns.map((c) => (
                <div
                  key={c.id ?? 'none'}
                  className="flex-1 border-l border-border px-3 py-3 text-sm font-bold text-foreground"
                >
                  {c.name}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {blocks.filter((b) => b.v.stylistId === c.id).length}
                  </span>
                </div>
              ))}
            </div>
            <div className="relative flex" style={{ height }}>
              <div className="relative w-[72px] flex-shrink-0">
                {hours.map((h) => (
                  <span
                    key={h}
                    className={cn(
                      'absolute right-3 text-xs text-muted-foreground',
                      h === start ? 'translate-y-0.5' : '-translate-y-1/2'
                    )}
                    style={{ top: (h - start) * PX_PER_MIN }}
                  >
                    {h < end ? hourLabel(h) : ''}
                  </span>
                ))}
              </div>
              {/* closed hours shading + hour lines */}
              <div className="pointer-events-none absolute inset-y-0 left-[72px] right-0">
                {open > start && (
                  <div
                    className="absolute inset-x-0 top-0 bg-muted"
                    style={{ height: (open - start) * PX_PER_MIN }}
                  />
                )}
                {close < end && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-muted"
                    style={{ height: (end - close) * PX_PER_MIN }}
                  />
                )}
                {hours.map((h) => (
                  <div
                    key={h}
                    className="absolute inset-x-0 border-t border-border"
                    style={{ top: (h - start) * PX_PER_MIN }}
                  />
                ))}
                {nowMin !== null && nowMin >= start && nowMin <= end && (
                  <div
                    className="absolute inset-x-0 z-[5] border-t-2 border-danger"
                    style={{ top: (nowMin - start) * PX_PER_MIN }}
                    aria-label="Now"
                  />
                )}
              </div>
              {columns.map((c) => (
                <div key={c.id ?? 'none'} className="relative flex-1 border-l border-border">
                  {layLanes(blocks.filter((b) => b.v.stylistId === c.id)).map((b) => (
                    <div
                      key={b.v.id}
                      title={`${b.v.customerName} · ${b.v.services.join(', ')}`}
                      className={cn(
                        'absolute overflow-hidden rounded-lg border-l-4 border px-2 py-1 text-xs shadow-sm',
                        STYLE[b.v.status]
                      )}
                      style={{
                        top: (b.from - start) * PX_PER_MIN + 1,
                        left: `calc(${(b.lane / b.lanes) * 100}% + 4px)`,
                        width: `calc(${100 / b.lanes}% - 8px)`,
                        height: Math.max(22, (b.to - b.from) * PX_PER_MIN - 2),
                      }}
                    >
                      <p className="truncate font-bold">
                        {clockOf(b.from)} {b.v.customerName}
                      </p>
                      <p className="truncate text-muted-foreground">
                        {b.v.services.join(', ')}
                        {b.v.billTotal !== null && <> · {inr(b.v.billTotal)}</>}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
      <p className="mt-4 text-sm text-muted-foreground">
        Grey shows when you’re closed. Walk-ins appear once they sit in the chair. Bookings from the
        app will show here as dashed blocks.
      </p>
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span className={cn('h-3.5 w-3.5 rounded border-l-4 border', className)} />
      {label}
    </span>
  );
}
