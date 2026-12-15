'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import Toggle from '@/components/ui/Toggle';
import { Select, Textarea } from '@/components/ui/Field';
import TimeOffForm from '@/components/schedule/TimeOffForm';
import { cn } from '@/lib/cn';
import {
  WEEKDAYS,
  WEEK_ORDER,
  hhmmLabel,
  kindLabel,
  rangeLabel,
  type DayHours,
  type TimeOffStatus,
} from '@/lib/schedule';
import type { Clash, MemberHours } from '@/server/schedule';
import { addTimeOffAction, cancelTimeOffAction, decideAction, saveHoursAction } from './actions';

interface Row {
  id: string;
  userId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  kind: string;
  note: string | null;
  status: TimeOffStatus;
}

type SalonHours = { opensAt: string; closesAt: string; weeklyOff: number[] };

const when = (iso: string | Date) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

export default function ScheduleManager({
  today,
  readOnly,
  salon,
  team,
  everyone,
  rows,
}: {
  today: string;
  readOnly: boolean;
  salon: SalonHours;
  team: MemberHours[];
  everyone: { userId: string; name: string }[];
  rows: Row[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; clashes?: Clash[] } | null>(
    null
  );
  const [deciding, setDeciding] = useState<{ row: Row; approve: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<MemberHours | null>(null);
  const waiting = rows.filter((r) => r.status === 'PENDING');
  const upcoming = rows.filter((r) => r.status === 'APPROVED');

  const done = (text: string, clashes: Clash[] = []) => {
    setNotice({ text, clashes });
    router.refresh();
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="CalendarDaysIcon" size={22} />
            </span>
            Time off & hours
          </h1>
          <p className="mt-1 text-muted-foreground">
            Nobody can book someone while they’re off or outside their hours, and walk-ins go to
            whoever is in.
          </p>
        </div>
        {!readOnly && (
          <Button icon="PlusIcon" onClick={() => setAdding(true)}>
            Add time off
          </Button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className={cn(
            'mt-6 rounded-xl px-4 py-3 text-sm',
            notice.bad
              ? 'bg-danger-soft font-medium text-danger-foreground'
              : 'bg-success-soft text-success-foreground'
          )}
        >
          <p className="font-medium">{notice.text}</p>
          {!!notice.clashes?.length && (
            <div className="mt-2 rounded-lg bg-card p-3 text-foreground">
              <p className="font-semibold">
                {notice.clashes.length} booking{notice.clashes.length === 1 ? '' : 's'} already in
                that time. Move or cancel {notice.clashes.length === 1 ? 'it' : 'them'} in the
                calendar:
              </p>
              <ul className="mt-1 space-y-0.5">
                {notice.clashes.map((c) => (
                  <li key={c.id}>
                    <a
                      className="font-semibold text-primary-dark hover:underline"
                      href={`/partner/dashboard/calendar?date=${new Date(c.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}`}
                    >
                      {when(c.startsAt)}
                    </a>{' '}
                    · {c.client}
                    {c.services ? ` · ${c.services}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Waiting for you"
            description={waiting.length ? undefined : 'No requests right now.'}
          />
          {waiting.length > 0 && (
            <ul className="mt-3 divide-y divide-border">
              {waiting.map((r) => (
                <li key={r.id} className="py-3">
                  <p className="text-sm font-semibold text-foreground">
                    {r.name}{' '}
                    <span className="font-normal text-muted-foreground">· {kindLabel(r.kind)}</span>
                  </p>
                  <p className="text-sm text-foreground">{rangeLabel(r)}</p>
                  {r.note && <p className="text-xs text-muted-foreground">“{r.note}”</p>}
                  {!readOnly && (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" onClick={() => setDeciding({ row: r, approve: true })}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDeciding({ row: r, approve: false })}
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Coming up"
            description={upcoming.length ? undefined : 'Nobody has time off coming up.'}
          />
          {upcoming.length > 0 && (
            <ul className="mt-3 divide-y divide-border">
              {upcoming.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {r.name}{' '}
                      <span className="font-normal text-muted-foreground">
                        · {kindLabel(r.kind)}
                      </span>
                    </p>
                    <p className="text-sm text-foreground">{rangeLabel(r)}</p>
                  </div>
                  {!readOnly && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await cancelTimeOffAction(r.id);
                          if (!res.ok) return setNotice({ text: res.error, bad: true });
                          done(`${r.name}’s time off is cancelled. They can be booked again then.`);
                        })
                      }
                    >
                      Cancel
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6" padding="none">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-display text-xl font-semibold text-foreground">Working hours</h2>
          <p className="text-sm text-muted-foreground">
            Salon hours: {hhmmLabel(salon.opensAt)} – {hhmmLabel(salon.closesAt)}
            {salon.weeklyOff.length
              ? `, closed ${salon.weeklyOff.map((d) => WEEKDAYS[d]).join(', ')}`
              : ''}
            . Give someone their own hours if they work less.
          </p>
        </div>
        {team.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            No one takes customers yet. Add your team on the Staff page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2 font-semibold">Who</th>
                  {WEEK_ORDER.map((wd) => (
                    <th key={wd} className="px-2 py-2 font-semibold">
                      {WEEKDAYS[wd]}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {team.map((m) => (
                  <tr key={m.userId}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-foreground">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.customHours ? 'Own hours' : 'Salon hours'}
                      </p>
                    </td>
                    {WEEK_ORDER.map((wd) => {
                      const d = m.days.find((x) => x.weekday === wd);
                      const closed = salon.weeklyOff.includes(wd);
                      const text = m.customHours
                        ? d
                          ? `${hhmmLabel(d.start)}–${hhmmLabel(d.end)}`
                          : 'Off'
                        : closed
                          ? 'Closed'
                          : 'Open hours';
                      return (
                        <td
                          key={wd}
                          className={cn(
                            'px-2 py-3 text-xs',
                            text === 'Off' || text === 'Closed'
                              ? 'text-muted-foreground'
                              : 'text-foreground'
                          )}
                        >
                          {text}
                        </td>
                      );
                    })}
                    <td className="px-5 py-3 text-right">
                      {!readOnly && (
                        <Button size="sm" variant="secondary" onClick={() => setEditing(m)}>
                          Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {deciding && (
        <DecideDialog
          row={deciding.row}
          approve={deciding.approve}
          onClose={() => setDeciding(null)}
          onDone={(text, clashes) => {
            setDeciding(null);
            done(text, clashes);
          }}
        />
      )}

      {adding && (
        <Modal open onClose={() => setAdding(false)} title="Add time off" size="lg">
          <AddTimeOff
            today={today}
            everyone={everyone}
            onDone={(text, clashes) => {
              setAdding(false);
              done(text, clashes);
            }}
          />
        </Modal>
      )}

      {editing && (
        <HoursDialog
          member={editing}
          salon={salon}
          onClose={() => setEditing(null)}
          onDone={(text) => {
            setEditing(null);
            done(text);
          }}
        />
      )}
    </>
  );
}

function DecideDialog({
  row,
  approve,
  onClose,
  onDone,
}: {
  row: Row;
  approve: boolean;
  onClose: () => void;
  onDone: (text: string, clashes: Clash[]) => void;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={approve ? `Approve ${row.name}’s time off?` : `Decline ${row.name}’s time off?`}
      description={`${rangeLabel(row)} · ${kindLabel(row.kind)}. They get an email.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={approve ? 'primary' : 'danger'}
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await decideAction(row.id, approve, note);
                if (!res.ok) return setError(res.error);
                onDone(
                  approve
                    ? `Approved. ${row.name} can’t be booked then.`
                    : `Declined. ${row.name} has been told.`,
                  res.clashes
                );
              })
            }
          >
            {approve ? 'Approve' : 'Decline'}
          </Button>
        </div>
      }
    >
      <Textarea
        label="Note to them (optional)"
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
        placeholder={approve ? 'e.g. Enjoy the wedding!' : 'e.g. Diwali week is too busy, sorry'}
      />
      {error && <p className="mt-2 text-sm font-medium text-danger-foreground">{error}</p>}
    </Modal>
  );
}

function AddTimeOff({
  today,
  everyone,
  onDone,
}: {
  today: string;
  everyone: { userId: string; name: string }[];
  onDone: (text: string, clashes: Clash[]) => void;
}) {
  const [who, setWho] = useState(everyone[0]?.userId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {error && (
        <p className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground">
          {error}
        </p>
      )}
      <TimeOffForm
        today={today}
        submitLabel="Add time off"
        pending={pending}
        onSubmit={(v) =>
          start(async () => {
            setError(null);
            const res = await addTimeOffAction(who, v);
            if (!res.ok) return setError(res.error);
            const name = everyone.find((e) => e.userId === who)?.name ?? 'They';
            onDone(`Added. ${name} can’t be booked then.`, res.clashes);
          })
        }
      >
        <Select label="Who" value={who} onChange={(e) => setWho(e.target.value)}>
          {everyone.map((e) => (
            <option key={e.userId} value={e.userId}>
              {e.name}
            </option>
          ))}
        </Select>
      </TimeOffForm>
    </>
  );
}

function HoursDialog({
  member,
  salon,
  onClose,
  onDone,
}: {
  member: MemberHours;
  salon: SalonHours;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [custom, setCustom] = useState(member.customHours);
  const [days, setDays] = useState<Record<number, DayHours | null>>(() =>
    Object.fromEntries(
      WEEK_ORDER.map((wd) => {
        const d = member.days.find((x) => x.weekday === wd);
        const open = !salon.weeklyOff.includes(wd);
        return [
          wd,
          member.customHours
            ? (d ?? null)
            : open
              ? { weekday: wd, start: salon.opensAt, end: salon.closesAt }
              : null,
        ];
      })
    )
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (wd: number, patch: Partial<DayHours> | null) =>
    setDays((all) => ({
      ...all,
      [wd]:
        patch === null
          ? null
          : {
              ...(all[wd] ?? { weekday: wd, start: salon.opensAt, end: salon.closesAt }),
              ...patch,
            },
    }));
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${member.name}’s working hours`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const list = Object.values(days).filter((d): d is DayHours => !!d);
                const res = await saveHoursAction(member.userId, { custom, days: list });
                if (!res.ok) return setError(res.error);
                onDone(`${member.name}’s hours are saved.`);
              })
            }
          >
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      }
    >
      <Toggle
        checked={custom}
        onChange={setCustom}
        label="Own hours"
        description={
          custom
            ? 'They can be booked only on these days and times (and only while the salon is open).'
            : 'Off: they work whenever the salon is open.'
        }
      />
      {custom && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {WEEK_ORDER.map((wd) => {
            const d = days[wd];
            return (
              <li key={wd} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <label className="flex w-28 items-center gap-2 text-sm font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={!!d}
                    onChange={(e) => set(wd, e.target.checked ? {} : null)}
                    className="h-4 w-4 accent-primary"
                  />
                  {WEEKDAYS[wd]}
                </label>
                {d ? (
                  <span className="flex items-center gap-2 text-sm">
                    <input
                      type="time"
                      step={900}
                      aria-label={`${WEEKDAYS[wd]} start`}
                      value={d.start}
                      onChange={(e) => set(wd, { start: e.target.value })}
                      className="h-9 rounded-lg border border-input bg-card px-2"
                    />
                    to
                    <input
                      type="time"
                      step={900}
                      aria-label={`${WEEKDAYS[wd]} end`}
                      value={d.end}
                      onChange={(e) => set(wd, { end: e.target.value })}
                      className="h-9 rounded-lg border border-input bg-card px-2"
                    />
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">Day off</span>
                )}
                {salon.weeklyOff.includes(wd) && (
                  <span className="text-xs text-warning-foreground">Salon closed</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="mt-3 text-sm font-medium text-danger-foreground">{error}</p>}
    </Modal>
  );
}
