'use client';

import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/ui/Avatar';
import Icon from '@/components/ui/AppIcon';
import { Input, Textarea } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { serviceCategories } from '@/data/serviceCategories';
import { minutesLabel, partOfDay, shortDay, type Slot } from '@/lib/slots';
import type { StaffColorIndex } from '@/types/partner';
import type { SlotsResult } from '@/server/booking';
import { bookAction } from './actions';

type Service = { id: string; name: string; category: string; price: number; durationMin: number };
type Day = { date: string; closed: boolean; isToday: boolean };

const categoryName = (slug: string) => serviceCategories.find((c) => c.slug === slug)?.name ?? slug;

export default function BookingFlow({
  salon,
  services,
  stylists,
  days,
  initial,
  user,
}: {
  salon: { id: string; slug: string; name: string };
  services: Service[];
  stylists: { id: string; name: string }[];
  days: Day[];
  initial: { serviceIds: string[]; staffId: string | null; date: string; time: number | null };
  user: { name: string | null } | null;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(initial.serviceIds);
  const [staffId, setStaffId] = useState<string | null>(initial.staffId);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState<number | null>(initial.time);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const request = useRef(0);
  const [name, setName] = useState(user?.name ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [booking, startBooking] = useTransition();

  const chosen = services.filter((s) => picked.includes(s.id));
  const total = chosen.reduce((a, s) => a + s.price, 0);
  const minutes = chosen.reduce((a, s) => a + s.durationMin, 0);
  const groups = useMemo(
    () =>
      [...new Set(services.map((s) => s.category))].map((c) => ({
        category: c,
        items: services.filter((s) => s.category === c),
      })),
    [services]
  );

  // The choices travel in the sign-in link, so signing in comes back to them. (Rewriting the
  // address bar on every tap would queue router updates that hold up server actions.)
  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (picked.length) p.set('services', picked.join(','));
    if (staffId) p.set('staff', staffId);
    p.set('date', date);
    if (time !== null) p.set('time', String(time));
    return p.toString();
  }, [picked, staffId, date, time]);

  const serviceKey = picked.join(',');
  useEffect(() => {
    if (picked.length === 0) {
      setSlots(null);
      return;
    }
    // Only the newest request may update the list, even if an older one answers later.
    const mine = ++request.current;
    setLoadingSlots(true);
    setSlotError(null);
    loadSlots(salon.id, date, picked, staffId)
      .then((res) => {
        if (mine !== request.current) return;
        if (!res.ok) {
          setSlots([]);
          setSlotError(res.error);
          return;
        }
        setSlots(res.slots);
        setTime((t) => (t !== null && res.slots.some((s) => s.minutes === t) ? t : null));
      })
      .catch(() => {
        if (mine === request.current)
          setSlotError('Couldn’t load free times. Check your connection.');
      })
      .finally(() => {
        if (mine === request.current) setLoadingSlots(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceKey, staffId, date, salon.id]);

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const slotGroups = (['Morning', 'Afternoon', 'Evening'] as const)
    .map((part) => ({ part, items: (slots ?? []).filter((s) => partOfDay(s.minutes) === part) }))
    .filter((g) => g.items.length > 0);
  const ready = picked.length > 0 && time !== null;
  const stylistName = staffId ? stylists.find((s) => s.id === staffId)?.name : null;

  const confirm = () =>
    startBooking(async () => {
      setError(null);
      const res = await bookAction({
        salonId: salon.id,
        serviceIds: picked,
        staffId,
        date,
        minutes: time,
        name,
        note,
      });
      if (!res.ok) {
        setError({ text: res.error, field: res.field });
        if (/no longer free|just booked/.test(res.error)) {
          setTime(null);
          const again = await loadSlots(salon.id, date, picked, staffId);
          if (again.ok) setSlots(again.slots);
        }
        return;
      }
      router.push(`/bookings/${res.id}?new=1`);
    });

  return (
    <div className="mt-8 space-y-10">
      {/* 1. Services */}
      <section aria-labelledby="step-services">
        <StepTitle n={1} id="step-services">
          What would you like?
        </StepTitle>
        <div className="mt-4 space-y-5">
          {groups.map((g) => (
            <div key={g.category}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {categoryName(g.category)}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.items.map((s) => {
                  const on = picked.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(s.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors',
                        on
                          ? 'border-primary bg-primary-soft'
                          : 'border-border bg-card hover:border-primary'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border',
                          on ? 'border-primary bg-primary text-white' : 'border-border'
                        )}
                        aria-hidden="true"
                      >
                        {on && <Icon name="CheckIcon" size={14} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-foreground">{s.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          {s.durationMin} min
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-foreground">₹{s.price}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Stylist */}
      <section aria-labelledby="step-stylist">
        <StepTitle n={2} id="step-stylist">
          Who should do it?
        </StepTitle>
        <div className="mt-4 flex flex-wrap gap-2">
          <Chip on={staffId === null} onClick={() => setStaffId(null)}>
            <Icon name="SparklesIcon" size={16} /> Any stylist
          </Chip>
          {stylists.map((s, i) => (
            <Chip key={s.id} on={staffId === s.id} onClick={() => setStaffId(s.id)}>
              <Avatar name={s.name} size="xs" colorIndex={((i % 6) + 1) as StaffColorIndex} />
              {s.name}
            </Chip>
          ))}
        </div>
      </section>

      {/* 3. Day and time */}
      <section aria-labelledby="step-time">
        <StepTitle n={3} id="step-time">
          When?
        </StepTitle>
        <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              disabled={d.closed}
              aria-pressed={date === d.date}
              onClick={() => setDate(d.date)}
              className={cn(
                'flex min-w-[76px] flex-col items-center rounded-2xl border px-3 py-2.5 text-sm transition-colors',
                date === d.date
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-foreground hover:border-primary',
                d.closed && 'cursor-not-allowed opacity-50 hover:border-border'
              )}
            >
              <span className="font-semibold">
                {d.isToday ? 'Today' : i === 1 ? 'Tomorrow' : shortDay(d.date).split(' ')[0]}
              </span>
              <span
                className={cn(
                  'text-xs',
                  date === d.date ? 'text-white/85' : 'text-muted-foreground'
                )}
              >
                {d.closed ? 'Closed' : shortDay(d.date).split(' ').slice(1).join(' ')}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5" aria-live="polite" aria-busy={loadingSlots} data-testid="slots">
          {picked.length === 0 ? (
            <p className="text-sm text-muted-foreground">Pick a service first to see free times.</p>
          ) : loadingSlots && slots === null ? (
            <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          ) : slotError ? (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
              {slotError}
            </p>
          ) : slotGroups.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
              No free times {stylistName ? `with ${stylistName} ` : ''}on {shortDay(date)}. Try
              another day{stylistName ? ' or Any stylist' : ''}.
            </p>
          ) : (
            <div className={cn('space-y-4 transition-opacity', loadingSlots && 'opacity-50')}>
              {slotGroups.map((g) => (
                <div key={g.part}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {g.part}
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                    {g.items.map((s) => (
                      <button
                        key={s.minutes}
                        type="button"
                        aria-pressed={time === s.minutes}
                        onClick={() => setTime(s.minutes)}
                        className={cn(
                          'h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors',
                          time === s.minutes
                            ? 'border-primary bg-primary text-white'
                            : 'border-border bg-card text-foreground hover:border-primary'
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Details */}
      {ready && user && (
        <section aria-labelledby="step-details">
          <StepTitle n={4} id="step-details">
            Your details
          </StepTitle>
          <div className="mt-4 space-y-4">
            {!user.name && (
              <Input
                label="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={error?.field === 'name' ? error.text : undefined}
                autoComplete="name"
                required
              />
            )}
            <Textarea
              label="Note for the salon (optional)"
              placeholder="e.g. “Short on the sides, please”"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 200))}
              hint={`${note.length}/200`}
              className="min-h-[80px]"
            />
          </div>
        </section>
      )}

      {/* Summary bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
          <div className="min-w-0 flex-1 text-sm">
            {picked.length === 0 ? (
              <p className="text-muted-foreground">No services picked yet</p>
            ) : (
              <>
                <p className="font-bold text-foreground">
                  ₹{total} · {minutes} min
                </p>
                {time !== null && (
                  <p className="font-semibold text-primary">
                    {shortDay(date)}, {minutesLabel(time)}
                  </p>
                )}
                <p className="truncate text-muted-foreground">
                  {chosen.map((s) => s.name).join(', ')} · {stylistName ?? 'Any stylist'}
                </p>
              </>
            )}
            {error && error.field !== 'name' && (
              <p role="alert" className="mt-1 font-semibold text-danger-foreground">
                {error.text}
              </p>
            )}
          </div>
          {user ? (
            <button
              type="button"
              onClick={confirm}
              disabled={!ready || booking}
              className="btn-primary h-12 rounded-full px-7 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {booking ? 'Booking…' : ready ? 'Confirm booking' : 'Pick a time'}
            </button>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/s/${salon.slug}/book?${query}`)}`}
              aria-disabled={!ready}
              className={cn(
                'btn-primary flex h-12 items-center rounded-full px-7 text-sm',
                !ready && 'pointer-events-none opacity-50'
              )}
            >
              Sign in to confirm
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

async function loadSlots(
  salonId: string,
  date: string,
  serviceIds: string[],
  staffId: string | null
): Promise<SlotsResult> {
  const q = new URLSearchParams({ date, services: serviceIds.join(',') });
  if (staffId) q.set('staff', staffId);
  const res = await fetch(`/api/salons/${salonId}/slots?${q}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`slots ${res.status}`);
  return res.json();
}

function StepTitle({ n, id, children }: { n: number; id: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="flex items-center gap-3 font-display text-2xl font-semibold text-foreground"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft font-sans text-sm font-bold text-primary">
        {n}
      </span>
      {children}
    </h2>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
        on
          ? 'border-primary bg-primary-soft text-primary-dark'
          : 'border-border bg-card text-foreground hover:border-primary'
      )}
    >
      {children}
    </button>
  );
}
