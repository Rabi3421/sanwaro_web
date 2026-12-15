'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import Link from 'next/link';
import { OWNER_CALENDAR_PATHS, type CalendarPaths } from './paths';
import { useRouter } from 'next/navigation';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Drawer from '@/components/ui/Drawer';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { minutesLabel, partOfDay, type Slot } from '@/lib/slots';
import type { DayBook, DayVisit } from '@/server/bookings';
import type { BookMenu } from '@/server/appointments';
import type { CustomerHit } from '@/server/pos';
import {
  bookAction,
  cancelBookingAction,
  checkInAction,
  moveBookingAction,
  noShowAction,
  searchClientsAction,
  slotsAction,
} from './actions';

export type CalView = 'day' | 'week';

const PX_PER_MIN = 1.4;
const SNAP = 15;
const UPCOMING = ['BOOKED', 'CONFIRMED'];

const STYLE: Record<string, string> = {
  BOOKED: 'border-primary bg-card border-dashed',
  CONFIRMED: 'border-primary bg-primary-soft/60',
  WAITING: 'border-warning bg-warning-soft',
  IN_SERVICE: 'border-gold bg-cream',
  COMPLETED: 'border-success bg-success-soft',
};
const STATUS_LABEL: Record<string, string> = {
  BOOKED: 'Booked online',
  CONFIRMED: 'Booked',
  WAITING: 'Arrived, in the queue',
  IN_SERVICE: 'In the chair',
  COMPLETED: 'Done',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};
const SOURCE: Record<string, string> = { WALK_IN: 'Walk-in', APP: 'Online', PHONE: 'By the salon' };

/** Minutes since midnight, India time. */
function istMinutes(d: Date | string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(d));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}
const hhmm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const hourLabel = (m: number) => {
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
};
export function shift(date: string, by: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const dayHead = (date: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`)
  );
const longDay = (date: string) =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

/** On the grid: anything at a known time. Walk-ins still waiting have no time yet. */
const onGrid = (v: DayVisit) =>
  ['BOOKED', 'CONFIRMED', 'IN_SERVICE', 'COMPLETED'].includes(v.status) ||
  (v.status === 'WAITING' && v.source !== 'WALK_IN');

interface Block {
  v: DayVisit;
  from: number;
  to: number;
  lane: number;
  lanes: number;
}

/** Visits that overlap in one column sit side by side. */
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

export interface BookDraft {
  date: string;
  minutes: number | null;
  staffId: string | null;
}

const PathsContext = createContext<CalendarPaths>(OWNER_CALENDAR_PATHS);

export default function CalendarBoard(
  props: React.ComponentProps<typeof CalendarBoardInner> & {
    paths?: CalendarPaths;
  }
) {
  const { paths, ...rest } = props;
  return (
    <PathsContext.Provider value={paths ?? OWNER_CALENDAR_PATHS}>
      <CalendarBoardInner {...rest} />
    </PathsContext.Provider>
  );
}

function CalendarBoardInner({
  view,
  date,
  today,
  days,
  book,
  menu,
  stylistFilter,
  readOnly,
  openBook,
}: {
  view: CalView;
  date: string;
  today: string;
  /** The dates shown: one for Day, seven for Week. */
  days: string[];
  book: DayBook;
  menu: BookMenu;
  stylistFilter: string | null;
  readOnly: boolean;
  openBook: boolean;
}) {
  const paths = useContext(PathsContext);
  const [draft, setDraft] = useState<BookDraft | null>(
    openBook && !readOnly
      ? { date: date < today ? today : date, minutes: null, staffId: stylistFilter }
      : null
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [nowMin, setNowMin] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNowMin(istMinutes(new Date()));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);

  const visit = openId ? (book.visits.find((v) => v.id === openId) ?? null) : null;
  const shown = book.visits.filter(
    (v) => onGrid(v) && (view === 'day' || !stylistFilter || v.stylistId === stylistFilter)
  );
  const blocks: Block[] = shown.map((v) => {
    const from = istMinutes(v.start);
    const end = istMinutes(v.end);
    return {
      v,
      from,
      to: Math.max(from + 15, end > from ? end : from + v.durationMin),
      lane: 0,
      lanes: 1,
    };
  });

  const open = hhmm(book.opensAt);
  const close = hhmm(book.closesAt);
  const start = Math.floor(Math.min(open, ...blocks.map((b) => b.from)) / 60) * 60;
  const end = Math.ceil(Math.max(close, ...blocks.map((b) => b.to)) / 60) * 60;
  const height = (end - start) * PX_PER_MIN;
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);

  const columns =
    view === 'day'
      ? [
          ...book.stylists.map((s) => ({
            key: s.userId,
            label: s.name,
            date,
            staffId: s.userId as string | null,
          })),
          ...(blocks.some((b) => !b.v.stylistId)
            ? [{ key: 'none', label: 'Not assigned', date, staffId: null }]
            : []),
        ]
      : days.map((d) => ({ key: d, label: dayHead(d), date: d, staffId: stylistFilter }));
  const inColumn = (c: (typeof columns)[number]) =>
    blocks.filter((b) =>
      view === 'day' ? (b.v.stylistId ?? null) === c.staffId : b.v.day === c.date
    );

  const missed = book.visits.filter((v) => v.status === 'CANCELLED' || v.status === 'NO_SHOW');
  const upcoming = book.visits.filter((v) => UPCOMING.includes(v.status));
  const waitingWalkIns = book.visits.filter(
    (v) => v.status === 'WAITING' && v.source === 'WALK_IN'
  );

  const clickEmpty = (e: React.MouseEvent<HTMLDivElement>, col: (typeof columns)[number]) => {
    if (readOnly) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const m = Math.floor((start + y / PX_PER_MIN) / SNAP) * SNAP;
    if (col.date < today) return;
    setDraft({ date: col.date, minutes: m, staffId: col.staffId });
  };

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
        <Legend className="border-primary bg-primary-soft/60" label="Booked" />
        <Legend className="border-dashed border-primary bg-card" label="Booked online" />
        <Legend className="border-warning bg-warning-soft" label="Arrived" />
        <Legend className="border-gold bg-cream" label="In the chair" />
        <Legend className="border-success bg-success-soft" label="Done" />
        {upcoming.length > 0 && <Badge tone="primary">{upcoming.length} upcoming</Badge>}
        {waitingWalkIns.length > 0 && view === 'day' && (
          <Badge tone="warning">{waitingWalkIns.length} walk-ins waiting</Badge>
        )}
        {missed.length > 0 && <Badge tone="neutral">{missed.length} cancelled / no-show</Badge>}
        {!readOnly && (
          <Button
            className="ml-auto"
            icon="PlusIcon"
            onClick={() =>
              setDraft({ date: date < today ? today : date, minutes: null, staffId: stylistFilter })
            }
          >
            Book
          </Button>
        )}
      </div>

      {columns.length === 0 ? (
        <Card className="mt-6">
          <p className="text-sm text-muted-foreground">
            No stylists are taking customers yet.{' '}
            {paths.team ? (
              <>
                Add stylists on the{' '}
                <Link href={paths.team} className="font-semibold text-primary">
                  Staff
                </Link>{' '}
                page.
              </>
            ) : (
              'Ask the owner to add them.'
            )}
          </p>
        </Card>
      ) : (
        <Card padding="none" className="mt-4 overflow-x-auto">
          <div style={{ minWidth: 64 + columns.length * (view === 'week' ? 140 : 180) }}>
            <div className="sticky top-0 z-10 flex border-b border-border bg-card">
              <div className="w-16 flex-shrink-0" />
              {columns.map((c) => {
                const isToday = view === 'week' && c.date === today;
                const off = view === 'week' && book.weeklyOff.includes(dow(c.date));
                return (
                  <div
                    key={c.key}
                    className={cn(
                      'flex-1 border-l border-border px-3 py-2.5 text-sm font-bold',
                      isToday ? 'text-primary' : 'text-foreground'
                    )}
                  >
                    {view === 'week' ? (
                      <Link href={`${paths.calendar}?date=${c.date}`} className="hover:underline">
                        {c.label}
                      </Link>
                    ) : (
                      c.label
                    )}
                    <span className="ml-2 font-normal text-muted-foreground">
                      {inColumn(c).length}
                    </span>
                    {off && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">Off</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="relative flex" style={{ height }}>
              <div className="relative w-16 flex-shrink-0">
                {hours.map((h) => (
                  <span
                    key={h}
                    className={cn(
                      'absolute right-2 text-xs text-muted-foreground',
                      h === start ? 'translate-y-0.5' : '-translate-y-1/2'
                    )}
                    style={{ top: (h - start) * PX_PER_MIN }}
                  >
                    {h < end ? hourLabel(h) : ''}
                  </span>
                ))}
              </div>
              {columns.map((c) => {
                const off = book.weeklyOff.includes(dow(c.date));
                const past = c.date < today;
                return (
                  <div
                    key={c.key}
                    onClick={(e) => clickEmpty(e, c)}
                    className={cn(
                      'relative flex-1 border-l border-border',
                      !readOnly && !past && 'cursor-copy',
                      (off || past) && 'bg-muted/50'
                    )}
                    title={readOnly || past ? undefined : 'Click a time to book'}
                  >
                    {open > start && (
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 bg-muted"
                        style={{ height: (open - start) * PX_PER_MIN }}
                      />
                    )}
                    {close < end && (
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 bg-muted"
                        style={{ height: (end - close) * PX_PER_MIN }}
                      />
                    )}
                    {hours.map((h) => (
                      <div
                        key={h}
                        className="pointer-events-none absolute inset-x-0 border-t border-border"
                        style={{ top: (h - start) * PX_PER_MIN }}
                      />
                    ))}
                    {c.date === today && nowMin !== null && nowMin >= start && nowMin <= end && (
                      <div
                        className="pointer-events-none absolute inset-x-0 z-[5] border-t-2 border-danger"
                        style={{ top: (nowMin - start) * PX_PER_MIN }}
                        aria-label="Now"
                      />
                    )}
                    {c.staffId &&
                      book.off
                        .filter((o) => o.staffId === c.staffId && o.date === c.date)
                        .map((o) => {
                          const top = Math.max(o.from, start);
                          const bottom = Math.min(o.to, end);
                          if (bottom <= top) return null;
                          return (
                            <div
                              key={`${o.from}-${o.label}`}
                              className="pointer-events-none absolute inset-x-0 z-[4] flex items-start justify-center overflow-hidden bg-[repeating-linear-gradient(135deg,rgba(120,113,108,0.10)_0,rgba(120,113,108,0.10)_6px,transparent_6px,transparent_12px)] pt-1"
                              style={{
                                top: (top - start) * PX_PER_MIN,
                                height: (bottom - top) * PX_PER_MIN,
                              }}
                            >
                              <span className="rounded bg-card/90 px-1.5 text-[10px] font-semibold text-muted-foreground">
                                {o.label}
                              </span>
                            </div>
                          );
                        })}
                    {layLanes(inColumn(c)).map((b) => (
                      <button
                        key={b.v.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenId(b.v.id);
                        }}
                        title={`${b.v.customerName} · ${b.v.services.join(', ')}`}
                        className={cn(
                          'absolute z-[6] overflow-hidden rounded-lg border border-l-4 px-2 py-1 text-left text-xs text-foreground shadow-sm transition-shadow hover:shadow-card-hover',
                          STYLE[b.v.status]
                        )}
                        style={{
                          top: (b.from - start) * PX_PER_MIN + 1,
                          left: `calc(${(b.lane / b.lanes) * 100}% + 3px)`,
                          width: `calc(${100 / b.lanes}% - 6px)`,
                          height: Math.max(22, (b.to - b.from) * PX_PER_MIN - 2),
                        }}
                      >
                        <p className="truncate font-bold">
                          {minutesLabel(b.from).replace(/ (am|pm)$/, '')} {b.v.customerName}
                          {b.v.customerBlocked && ' ⚠'}
                        </p>
                        <p className="truncate text-muted-foreground">
                          {view === 'week' && b.v.stylist ? `${b.v.stylist.split(' ')[0]} · ` : ''}
                          {b.v.services.join(', ')}
                        </p>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}
      <p className="mt-4 text-sm text-muted-foreground">
        {readOnly
          ? 'Grey shows when you’re closed.'
          : 'Click an empty time to book it. Click a booking to check the client in, move or cancel it. Grey shows when you’re closed; striped, when someone is off.'}
      </p>

      {draft && (
        <BookDialog
          key={`${draft.date}-${draft.minutes}-${draft.staffId}`}
          draft={draft}
          today={today}
          menu={menu}
          onClose={() => setDraft(null)}
        />
      )}
      <VisitDrawer
        key={visit?.id ?? 'none'}
        visit={visit}
        today={today}
        menu={menu}
        readOnly={readOnly}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span className={cn('h-3.5 w-3.5 rounded border border-l-4', className)} />
      {label}
    </span>
  );
}

// ---- time picker -------------------------------------------------------------------------

/** Free times for the chosen services, stylist and day; refetched when any of them change. */
function useSlots(
  date: string,
  serviceIds: string[],
  staffId: string | null,
  exceptId: string | null = null
) {
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    slots: Slot[];
    closed: boolean;
    durationMin: number;
    price: number;
  }>({ loading: false, error: null, slots: [], closed: false, durationMin: 0, price: 0 });
  const key = `${date}|${serviceIds.join(',')}|${staffId}|${exceptId}`;
  useEffect(() => {
    if (!serviceIds.length || !date) {
      setState((s) => ({ ...s, slots: [], error: null, loading: false }));
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    slotsAction(date, serviceIds, staffId, exceptId).then((res) => {
      if (!live) return;
      if (!res.ok) setState((s) => ({ ...s, loading: false, error: res.error, slots: [] }));
      else
        setState({
          loading: false,
          error: null,
          slots: res.slots,
          closed: res.closed,
          durationMin: res.durationMin,
          price: res.price,
        });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

function TimePicker({
  slots,
  loading,
  error,
  closed,
  value,
  onChange,
}: {
  slots: Slot[];
  loading: boolean;
  error: string | null;
  closed: boolean;
  value: number | null;
  onChange: (m: number) => void;
}) {
  if (loading) return <p className="text-sm text-muted-foreground">Finding free times…</p>;
  if (error) return <p className="text-sm font-medium text-danger-foreground">{error}</p>;
  if (closed) return <p className="text-sm text-muted-foreground">You’re closed this day.</p>;
  if (!slots.length)
    return (
      <p className="text-sm text-muted-foreground">
        No free time left this day. Try another day or stylist.
      </p>
    );
  const parts = ['Morning', 'Afternoon', 'Evening'] as const;
  return (
    <div className="space-y-3">
      {parts.map((p) => {
        const list = slots.filter((s) => partOfDay(s.minutes) === p);
        if (!list.length) return null;
        return (
          <div key={p}>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {p}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {list.map((s) => (
                <button
                  key={s.minutes}
                  type="button"
                  onClick={() => onChange(s.minutes)}
                  aria-pressed={value === s.minutes}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-sm font-semibold tabular-nums transition-colors',
                    value === s.minutes
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:border-primary'
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- + Book --------------------------------------------------------------------------------

type Client =
  | { type: 'EXISTING'; id: string; name: string; phone: string | null; blocked: boolean }
  | { type: 'NEW'; name: string; phone: string };

const fieldCls =
  'h-11 w-full rounded-xl border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none';

function BookDialog({
  draft,
  today,
  menu,
  onClose,
}: {
  draft: BookDraft;
  today: string;
  menu: BookMenu;
  onClose: () => void;
}) {
  const paths = useContext(PathsContext);
  const router = useRouter();
  const [client, setClient] = useState<Client | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [sq, setSq] = useState('');
  const [staffId, setStaffId] = useState<string | null>(
    draft.staffId && menu.stylists.some((s) => s.id === draft.staffId) ? draft.staffId : null
  );
  const [date, setDate] = useState(draft.date);
  const [minutes, setMinutes] = useState<number | null>(draft.minutes);
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const slots = useSlots(date, serviceIds, staffId);

  // Keep the clicked time only if it's still free for what was picked.
  const chosenFree = minutes !== null && slots.slots.some((s) => s.minutes === minutes);
  const chosen = menu.services.filter((s) => serviceIds.includes(s.id));
  const term = sq.trim().toLowerCase();
  const list = menu.services.filter((s) => !term || s.name.toLowerCase().includes(term));
  const groups = [...new Set(list.map((s) => s.category))];

  const submit = () =>
    start(async () => {
      setError(null);
      if (!client) return setError('Pick or add the client.');
      if (!serviceIds.length) return setError('Pick at least one service.');
      if (minutes === null || !chosenFree) return setError('Pick a free time.');
      const res = await bookAction({
        customer:
          client.type === 'EXISTING'
            ? { type: 'EXISTING', id: client.id }
            : { type: 'NEW', name: client.name.trim(), phone: client.phone.trim() },
        serviceIds,
        staffId,
        date,
        minutes,
        note,
        notify,
      });
      if (!res.ok) return setError(res.error);
      onClose();
      router.push(`${paths.calendar}?date=${date}`);
      router.refresh();
    });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Book an appointment"
      description="For a client who phoned, messaged or asked at the desk."
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {chosen.length > 0 && (
              <>
                <span className="font-bold text-foreground">
                  {inr(chosen.reduce((a, s) => a + s.price, 0))}
                </span>{' '}
                · {chosen.reduce((a, s) => a + s.durationMin, 0)} min
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending}>
              {pending ? 'Booking…' : 'Book'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 text-sm font-bold text-foreground">1. Client</h3>
          <ClientPicker client={client} onChange={setClient} />
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-foreground">2. Services</h3>
          {chosen.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {chosen.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setServiceIds((ids) => ids.filter((i) => i !== s.id))}
                  className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"
                >
                  {s.name} <Icon name="XMarkIcon" size={12} />
                </button>
              ))}
            </div>
          )}
          <input
            value={sq}
            onChange={(e) => setSq(e.target.value)}
            placeholder="Search services"
            aria-label="Search services"
            className={fieldCls}
          />
          <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-border p-2">
            {groups.map((g) => (
              <div key={g}>
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {g}
                </p>
                {list
                  .filter((s) => s.category === g)
                  .map((s) => {
                    const on = serviceIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm',
                          on ? 'bg-primary-soft' : 'hover:bg-muted'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setServiceIds((ids) =>
                              on ? ids.filter((i) => i !== s.id) : [...ids, s.id]
                            )
                          }
                          className="h-4 w-4 accent-[#B56F4A]"
                        />
                        <span className="flex-1 font-medium text-foreground">{s.name}</span>
                        <span className="text-muted-foreground">{s.durationMin} min</span>
                        <span className="w-16 text-right font-semibold tabular-nums">
                          {inr(s.price)}
                        </span>
                      </label>
                    );
                  })}
              </div>
            ))}
            {list.length === 0 && (
              <p className="p-2 text-sm text-muted-foreground">No service matches.</p>
            )}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-foreground">3. Stylist, day and time</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={staffId ?? ''}
              onChange={(e) => setStaffId(e.target.value || null)}
              aria-label="Stylist"
              className={fieldCls}
            >
              <option value="">Any stylist</option>
              {menu.stylists.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={date}
              min={today}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Day"
              className={fieldCls}
            />
          </div>
          <div className="mt-3">
            {serviceIds.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Pick services to see free times
                {minutes !== null && <> (you clicked {minutesLabel(minutes)})</>}.
              </p>
            ) : (
              <>
                {minutes !== null && !chosenFree && !slots.loading && (
                  <p className="mb-2 text-sm text-warning-foreground">
                    {minutesLabel(minutes)} isn’t free for these services. Pick another time.
                  </p>
                )}
                <TimePicker {...slots} value={chosenFree ? minutes : null} onChange={setMinutes} />
              </>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Note for the team (optional)"
            aria-label="Note"
            className={fieldCls}
          />
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
              className="h-4 w-4 accent-[#B56F4A]"
            />
            Send the client an SMS with the time
          </label>
        </section>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function ClientPicker({
  client,
  onChange,
}: {
  client: Client | null;
  onChange: (c: Client | null) => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setBusy(true);
      setHits(await searchClientsAction(q));
      setBusy(false);
    }, 250);
  }, [q]);

  if (client?.type === 'EXISTING')
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary bg-primary-soft/40 px-4 py-3">
        <div>
          <p className="font-bold text-foreground">{client.name}</p>
          <p className="text-sm text-muted-foreground">{client.phone}</p>
          {client.blocked && (
            <p className="mt-1 text-xs font-bold text-danger-foreground">
              Blocked client. Check their notes before booking.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-sm font-semibold text-primary"
        >
          Change
        </button>
      </div>
    );

  if (client?.type === 'NEW')
    return (
      <div className="space-y-2 rounded-xl border border-border p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            value={client.name}
            onChange={(e) => onChange({ ...client, name: e.target.value })}
            placeholder="Name"
            aria-label="Client name"
            maxLength={60}
            autoFocus
            className={fieldCls}
          />
          <input
            value={client.phone}
            onChange={(e) => onChange({ ...client, phone: e.target.value })}
            placeholder="10-digit mobile"
            aria-label="Client mobile"
            inputMode="tel"
            maxLength={16}
            className={fieldCls}
          />
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-sm font-semibold text-primary"
        >
          Search existing clients instead
        </button>
      </div>
    );

  return (
    <div className="space-y-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or mobile"
        aria-label="Search clients"
        autoFocus
        className={fieldCls}
      />
      {(hits.length > 0 || busy) && (
        <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {busy && !hits.length && (
            <li className="px-4 py-2.5 text-sm text-muted-foreground">Searching…</li>
          )}
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    type: 'EXISTING',
                    id: h.id,
                    name: h.name,
                    phone: h.phone,
                    blocked: h.blocked,
                  })
                }
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted"
              >
                <span>
                  <span className="font-semibold text-foreground">{h.name}</span>
                  <span className="ml-2 tabular-nums text-muted-foreground">{h.phone}</span>
                </span>
                {h.blocked ? (
                  <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger-foreground">
                    Blocked
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">{h.visits} visits</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => {
          const digits = q.replace(/\D/g, '');
          onChange({
            type: 'NEW',
            name: digits.length >= 6 ? '' : q.trim(),
            phone: digits.length >= 6 ? q.trim() : '',
          });
        }}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
      >
        <Icon name="UserPlusIcon" size={16} /> New client
      </button>
    </div>
  );
}

// ---- booking panel -------------------------------------------------------------------------

function VisitDrawer({
  visit: v,
  today,
  menu,
  readOnly,
  onClose,
}: {
  visit: DayVisit | null;
  today: string;
  menu: BookMenu;
  readOnly: boolean;
  onClose: () => void;
}) {
  const paths = useContext(PathsContext);
  const router = useRouter();
  const [mode, setMode] = useState<'view' | 'move' | 'cancel'>('view');
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Move form
  const [date, setDate] = useState(v?.day ?? today);
  const [staffId, setStaffId] = useState<string | null>(v?.stylistId ?? null);
  const [minutes, setMinutes] = useState<number | null>(null);
  // Only services still on the menu can be checked for free times.
  const serviceIds = useMemo(
    () => (v ? v.serviceIds.filter((id) => menu.services.some((s) => s.id === id)) : []),
    [v, menu.services]
  );
  const slots = useSlots(mode === 'move' ? date : '', serviceIds, staffId, v?.id ?? null);

  if (!v) return null;
  const upcoming = UPCOMING.includes(v.status);
  const started = new Date(v.start).getTime() <= Date.now();
  const from = istMinutes(v.start);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string, close = false) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error ?? 'Could not do that.');
      setDone(msg);
      setMode('view');
      router.refresh();
      if (close) onClose();
    });

  return (
    <Drawer
      open
      onClose={onClose}
      title={v.customerName}
      description={`${longDay(v.day)} · ${minutesLabel(from)}`}
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge
            tone={
              v.status === 'COMPLETED'
                ? 'success'
                : v.status === 'NO_SHOW'
                  ? 'danger'
                  : upcoming
                    ? 'primary'
                    : 'warning'
            }
          >
            {STATUS_LABEL[v.status] ?? v.status}
          </Badge>
          <Badge tone="outline">{SOURCE[v.source] ?? v.source}</Badge>
          {v.token !== null && <Badge tone="gold">Token {v.token}</Badge>}
          {v.customerBlocked && <Badge tone="danger">Blocked client</Badge>}
        </div>
        <dl className="grid grid-cols-[110px,1fr] gap-y-2">
          <dt className="text-muted-foreground">Services</dt>
          <dd className="font-semibold text-foreground">{v.services.join(', ') || '—'}</dd>
          <dt className="text-muted-foreground">Stylist</dt>
          <dd className="text-foreground">{v.stylist ?? 'Not assigned'}</dd>
          <dt className="text-muted-foreground">Time</dt>
          <dd className="text-foreground">
            {minutesLabel(from)} · {v.durationMin} min
          </dd>
          <dt className="text-muted-foreground">Price</dt>
          <dd className="text-foreground">{inr(v.price)}</dd>
          {v.customerPhone && (
            <>
              <dt className="text-muted-foreground">Mobile</dt>
              <dd>
                <a href={`tel:${v.customerPhone}`} className="font-semibold text-primary">
                  {v.customerPhone}
                </a>
              </dd>
            </>
          )}
          {v.note && (
            <>
              <dt className="text-muted-foreground">Note</dt>
              <dd className="text-foreground">{v.note}</dd>
            </>
          )}
          {v.billTotal !== null && (
            <>
              <dt className="text-muted-foreground">Bill</dt>
              <dd className="font-semibold text-success-foreground">{inr(v.billTotal)} paid</dd>
            </>
          )}
        </dl>
        {paths.clientPrefix && (
          <Link
            href={`${paths.clientPrefix}${v.customerId}`}
            className="inline-flex items-center gap-1 font-semibold text-primary"
          >
            Client history <Icon name="ArrowRightIcon" size={14} />
          </Link>
        )}

        {done && (
          <p className="rounded-xl bg-success-soft px-4 py-3 font-medium text-success-foreground">
            {done}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}

        {!readOnly && upcoming && mode === 'view' && (
          <div className="space-y-2 border-t border-border pt-4">
            {v.day === today && (
              <Button
                fullWidth
                icon="CheckCircleIcon"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const r = await checkInAction(v.id);
                    return r.ok ? { ok: true } : r;
                  }, 'Checked in. They’re in the walk-in queue now.')
                }
              >
                Arrived, add to queue
              </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                icon="ArrowsRightLeftIcon"
                onClick={() => setMode('move')}
              >
                Move
              </Button>
              <Button variant="secondary" icon="XCircleIcon" onClick={() => setMode('cancel')}>
                Cancel
              </Button>
            </div>
            {started && (
              <Button
                variant="ghost"
                fullWidth
                icon="NoSymbolIcon"
                disabled={pending}
                onClick={() => run(() => noShowAction(v.id), 'Marked as no-show.')}
              >
                Didn’t come (no-show)
              </Button>
            )}
          </div>
        )}

        {!readOnly && upcoming && mode === 'cancel' && (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="font-semibold text-foreground">Cancel this booking?</p>
            {v.customerPhone && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notify}
                  onChange={(e) => setNotify(e.target.checked)}
                  className="h-4 w-4 accent-[#B56F4A]"
                />
                Tell the client by SMS
              </label>
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setMode('view')}>
                Keep it
              </Button>
              <Button
                variant="danger"
                disabled={pending}
                onClick={() => run(() => cancelBookingAction(v.id, notify), 'Booking cancelled.')}
              >
                Cancel booking
              </Button>
            </div>
          </div>
        )}

        {!readOnly && upcoming && mode === 'move' && (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="font-semibold text-foreground">Move to</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="date"
                value={date}
                min={today}
                onChange={(e) => {
                  setDate(e.target.value);
                  setMinutes(null);
                }}
                aria-label="New day"
                className={fieldCls}
              />
              <select
                value={staffId ?? ''}
                onChange={(e) => {
                  setStaffId(e.target.value || null);
                  setMinutes(null);
                }}
                aria-label="Stylist"
                className={fieldCls}
              >
                <option value="">Any stylist</option>
                {menu.stylists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {serviceIds.length === 0 ? (
              <p className="text-muted-foreground">
                This booking’s services are no longer on your menu.
              </p>
            ) : serviceIds.length < v.serviceIds.length ? (
              <p className="text-muted-foreground">
                Some of this booking’s services were taken off your menu, so it can’t be moved.
                Cancel it and book again.
              </p>
            ) : (
              <TimePicker {...slots} value={minutes} onChange={setMinutes} />
            )}
            {v.customerPhone && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notify}
                  onChange={(e) => setNotify(e.target.checked)}
                  className="h-4 w-4 accent-[#B56F4A]"
                />
                Tell the client by SMS
              </label>
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setMode('view')}>
                Back
              </Button>
              <Button
                disabled={pending || minutes === null}
                onClick={() =>
                  run(
                    () => moveBookingAction(v.id, { date, minutes, staffId, notify }),
                    `Moved to ${minutesLabel(minutes ?? 0)}.`,
                    true
                  )
                }
              >
                Move booking
              </Button>
            </div>
          </div>
        )}

        {(v.status === 'WAITING' || v.status === 'IN_SERVICE') && (
          <Button href={paths.queue} variant="secondary" fullWidth icon="QueueListIcon">
            Open the queue
          </Button>
        )}
        {v.status === 'COMPLETED' && v.billTotal === null && !readOnly && (
          <Button href={paths.pos} fullWidth icon="ShoppingBagIcon">
            Bill at the POS (Settle visit)
          </Button>
        )}
      </div>
    </Drawer>
  );
}
