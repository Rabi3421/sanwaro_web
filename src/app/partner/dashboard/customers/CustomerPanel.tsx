'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { Input, Textarea } from '@/components/ui/Field';
import { formatDateTime, timeAgo } from '@/lib/datetime';
import { inr } from '@/lib/pay';
import type { CustomerDetail } from '@/server/customers';
import { STAGE_LABEL, STAGE_TONE, winBackText } from '@/lib/clients';
import { HOLDING_STATE, daysLeft } from '@/lib/packages';
import { MOVE_LABEL } from '@/lib/loyalty';
import { adjustPointsAction } from '../loyalty/actions';
import { cn } from '@/lib/cn';
import { setCustomerBlockedAction, updateCustomerAction } from './actions';
import { openChatAction, setOptOutAction } from '../whatsapp/actions';
import Toggle from '@/components/ui/Toggle';

const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };
const STATUS: Record<string, { label: string; tone: 'neutral' | 'danger' | 'warning' }> = {
  CANCELLED: { label: 'Left without service', tone: 'neutral' },
  NO_SHOW: { label: 'No-show', tone: 'danger' },
  WAITING: { label: 'Waiting now', tone: 'warning' },
  IN_SERVICE: { label: 'In the chair', tone: 'warning' },
  BOOKED: { label: 'Booked', tone: 'warning' },
  CONFIRMED: { label: 'Booked', tone: 'warning' },
};

type Props = {
  customer: Omit<CustomerDetail, 'phone'> & { phone: string | null; waPhone: string | null };
  closeHref: string;
  salonName: string;
  canManage: boolean;
};

export default function CustomerPanel({ customer: c, closeHref, salonName, canManage }: Props) {
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const block = (on: boolean) =>
    start(async () => {
      setBlockError(null);
      const res = await setCustomerBlockedAction(c.id, on, reason);
      if (!res.ok) return setBlockError(res.error ?? 'Could not change this.');
      setBlocking(false);
      setReason('');
      router.refresh();
    });
  const winBack = c.stage === 'AT_RISK' || c.stage === 'LAPSED' || c.stage === 'ONE_TIME';
  const [name, setName] = useState(c.name);
  const [notes, setNotes] = useState(c.notes);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const dirty = name !== c.name || notes !== c.notes;

  const save = () =>
    start(async () => {
      setErrors({});
      const res = await updateCustomerAction(c.id, { name, notes });
      if (!res.ok) return setErrors(res.fieldErrors ?? { _: res.error ?? 'Could not save.' });
      setSaved(true);
      router.refresh();
    });

  return (
    <Card className="h-fit lg:sticky lg:top-6" aria-label={`Customer ${c.name}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-2xl font-semibold text-foreground">{c.name}</h2>
          {c.phone && <p className="text-sm text-muted-foreground">{c.phone}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span
              className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', STAGE_TONE[c.stage])}
            >
              {STAGE_LABEL[c.stage]}
            </span>
            {c.vip && (
              <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-0.5 text-xs font-bold text-warning-foreground">
                <Icon name="StarIcon" size={12} /> VIP
              </span>
            )}
            {c.noShowRisk && (
              <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger-foreground">
                {c.noShows} no-show{c.noShows === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>
        <Link
          href={closeHref}
          scroll={false}
          aria-label="Close"
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Icon name="XMarkIcon" size={18} />
        </Link>
      </div>

      {c.blocked && (
        <div className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-foreground">
          <p className="font-bold">Blocked{c.blockedAt ? ` ${timeAgo(c.blockedAt)}` : ''}</p>
          {c.blockedReason && <p className="mt-0.5">{c.blockedReason}</p>}
          <p className="mt-1 text-xs">They can’t book online. The desk can still serve them.</p>
          {canManage && (
            <button
              type="button"
              onClick={() => block(false)}
              disabled={pending}
              className="mt-2 font-bold underline"
            >
              Unblock
            </button>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Mini label="Visits" value={String(c.visitCount)} />
        <Mini label="Lifetime spend" value={inr(c.spent)} />
        <Mini label="Last visit" value={c.lastVisitAt ? timeAgo(c.lastVisitAt) : '—'} />
      </div>
      <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
        {c.visitCount > 0 && (
          <li>
            Average bill <span className="font-semibold text-foreground">{inr(c.avgBill)}</span>
            {c.avgGapDays !== null && (
              <>
                {' '}
                · comes every{' '}
                <span className="font-semibold text-foreground">
                  {c.avgGapDays < 1 ? 'day' : `~${c.avgGapDays} days`}
                </span>
              </>
            )}
          </li>
        )}
        {c.favouriteStylist && (
          <li>
            Usually goes to{' '}
            <span className="font-semibold text-foreground">{c.favouriteStylist}</span>
          </li>
        )}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {c.waPhone && (
          <Button
            size="sm"
            variant={winBack ? 'primary' : 'secondary'}
            icon="ChatBubbleLeftRightIcon"
            href={`https://wa.me/${c.waPhone}${winBack ? `?text=${encodeURIComponent(winBackText(c.name, salonName, c.stage))}` : ''}`}
            target="_blank"
            rel="noreferrer"
          >
            {winBack ? 'Send “we miss you”' : 'WhatsApp'}
          </Button>
        )}
        {canManage && !c.blocked && !blocking && (
          <Button size="sm" variant="ghost" icon="NoSymbolIcon" onClick={() => setBlocking(true)}>
            Block
          </Button>
        )}
      </div>
      {blocking && (
        <div className="mt-3 space-y-2 rounded-xl border border-border p-3">
          <Input
            label="Why block this client?"
            placeholder="e.g. Missed 3 bookings, rude to staff"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            error={blockError ?? undefined}
            hint="Only your team sees this. They won’t be able to book online."
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setBlocking(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="danger" onClick={() => block(true)} disabled={pending}>
              Block
            </Button>
          </div>
        </div>
      )}

      <form
        className="mt-6 space-y-4 border-t border-border pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Input
          label="Name"
          value={name}
          onChange={(e) => {
            setSaved(false);
            setName(e.target.value);
          }}
          error={errors.name}
        />
        <Textarea
          label="Notes"
          value={notes}
          onChange={(e) => {
            setSaved(false);
            setNotes(e.target.value);
          }}
          error={errors.notes}
          placeholder="Preferred style, clipper number, allergies, likes to chat…"
          hint={
            c.notesUpdatedAt
              ? `Updated ${timeAgo(c.notesUpdatedAt)}${c.notesBy ? ` by ${c.notesBy}` : ''}. Your team sees these notes.`
              : 'Your team sees these notes.'
          }
          className="min-h-[96px]"
        />
        {errors._ && <p className="text-sm font-medium text-danger-foreground">{errors._}</p>}
        <div className="flex items-center justify-end gap-3">
          {saved && !dirty && (
            <span className="flex items-center gap-1 text-sm font-semibold text-success-foreground">
              <Icon name="CheckCircleIcon" size={16} /> Saved
            </span>
          )}
          <Button type="submit" size="sm" disabled={!dirty || pending}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>

      {(c.loyalty.enabled || c.loyalty.moves.length > 0) && c.phone && (
        <PointsSection customerId={c.id} loyalty={c.loyalty} canManage={canManage} />
      )}

      {c.phone && (
        <WhatsAppSection
          customerId={c.id}
          optedOutAt={c.waOptedOutAt}
          source={c.waOptOutSource}
          canManage={canManage}
        />
      )}

      {c.holdings.length > 0 && (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="text-sm font-bold text-foreground">Packages and memberships</h3>
          <ul className="mt-3 space-y-2">
            {c.holdings.map((h) => {
              const st = HOLDING_STATE[h.state];
              const days = daysLeft(h.expiresAt);
              return (
                <li
                  key={h.id}
                  className={cn(
                    'rounded-xl border px-4 py-3 text-sm',
                    h.state === 'ACTIVE' ? 'border-success/40 bg-success-soft/30' : 'border-border'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {h.name}{' '}
                      <span className="font-normal text-muted-foreground">· {inr(h.price)}</span>
                    </span>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', st.tone)}>
                      {st.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      ...h.items.map((i) => `${i.name} ${i.sessions - i.used}/${i.sessions} left`),
                      h.serviceDiscountPct ? `${h.serviceDiscountPct}% off services` : '',
                      h.productDiscountPct ? `${h.productDiscountPct}% off products` : '',
                      h.priorityBooking ? 'Priority booking' : '',
                      h.state === 'ACTIVE' && days !== null
                        ? days <= 1
                          ? 'ends today'
                          : `${days} days left`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 border-t border-border pt-5">
        <h3 className="text-sm font-bold text-foreground">Visit history</h3>
        {c.visits.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No visits yet.</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {c.visits.map((v) => {
              const st = STATUS[v.status];
              return (
                <li key={v.id} className="rounded-xl bg-muted px-4 py-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">
                        {v.services.length ? v.services.join(', ') : 'Visit'}
                        {v.status === 'SALE' && (
                          <span className="ml-1.5 text-xs font-semibold text-muted-foreground">
                            · counter sale
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(v.date)}
                        {v.stylist && <> · {v.stylist}</>}
                      </p>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      {v.total !== null ? (
                        <>
                          <p className="font-semibold tabular-nums text-foreground">
                            {inr(v.total)}
                          </p>
                          {v.receiptCode ? (
                            <a
                              href={`/r/${v.receiptCode}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-primary"
                            >
                              #{v.billNo} · {MODE[v.mode ?? ''] ?? v.mode}
                            </a>
                          ) : null}
                        </>
                      ) : st ? (
                        <Badge tone={st.tone}>{st.label}</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not billed</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Card>
  );
}

function PointsSection({
  customerId,
  loyalty,
  canManage,
}: {
  customerId: string;
  loyalty: CustomerDetail['loyalty'];
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sign, setSign] = useState<1 | -1>(1);
  const [pts, setPts] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const fmt = (n: number) => n.toLocaleString('en-IN');
  return (
    <div className="mt-6 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-foreground">Loyalty points</h3>
        {canManage && !open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-sm font-semibold text-primary hover:text-primary-dark"
          >
            Adjust
          </button>
        )}
      </div>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-3xl font-semibold tabular-nums text-primary-dark">
          {fmt(loyalty.balance)}
        </span>
        <span className="text-sm text-muted-foreground">
          points (worth {inr(loyalty.balance)})
          {loyalty.lapsed > 0 && ` · ${fmt(loyalty.lapsed)} lapsed`}
          {loyalty.expiresAt &&
            loyalty.balance > 0 &&
            ` · lapse ${formatDateTime(loyalty.expiresAt).split(',')[0]} without a visit`}
        </span>
      </p>
      {open && (
        <form
          className="mt-3 space-y-2 rounded-xl bg-muted p-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            start(async () => {
              const res = await adjustPointsAction(customerId, sign * (Number(pts) || 0), note);
              if (!res.ok) return setError(res.error);
              setOpen(false);
              setPts('');
              setNote('');
              router.refresh();
            });
          }}
        >
          <div className="flex gap-2">
            <div className="flex rounded-xl border border-border bg-card p-0.5">
              {([1, -1] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setSign(v)}
                  aria-pressed={sign === v}
                  className={cn(
                    'rounded-lg px-3 text-sm font-bold',
                    sign === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  )}
                >
                  {v === 1 ? 'Add' : 'Take away'}
                </button>
              ))}
            </div>
            <input
              value={pts}
              onChange={(e) => setPts(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              placeholder="Points"
              aria-label="Points"
              className="h-10 w-24 rounded-xl border border-border bg-card px-3 text-right text-sm tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 200))}
            placeholder="Reason, e.g. birthday gift"
            aria-label="Reason"
            className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none"
          />
          {error && <p className="text-xs font-medium text-danger-foreground">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" disabled={pending || !pts}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      )}
      {loyalty.moves.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {loyalty.moves.slice(0, 6).map((m) => (
            <li key={m.id} className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {MOVE_LABEL[m.kind]}
                {m.billNo !== null && ` · bill #${m.billNo}`}
                {m.kind === 'ADJUST' && m.note && ` · ${m.note}`}
                <span className="text-xs"> · {timeAgo(m.at)}</span>
              </span>
              <span
                className={cn(
                  'font-semibold tabular-nums',
                  m.points > 0 ? 'text-success-foreground' : 'text-danger-foreground'
                )}
              >
                {m.points > 0 ? '+' : '−'}
                {fmt(Math.abs(m.points))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted px-2 py-2.5">
      <p className="truncate font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/** Whether Sanwaro may send this client WhatsApp messages (offers, reminders, receipts). */
function WhatsAppSection({
  customerId,
  optedOutAt,
  source,
  canManage,
}: {
  customerId: string;
  optedOutAt: Date | null;
  source: 'REPLY' | 'OWNER' | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(!optedOutAt);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byReply = !!optedOutAt && source === 'REPLY';
  return (
    <div className="mt-6 border-t border-border pt-5">
      <Toggle
        checked={on}
        onChange={(v) =>
          start(async () => {
            setError(null);
            setOn(v);
            const res = await setOptOutAction(customerId, !v);
            if (!res.ok) {
              setOn(!v);
              return setError(res.error);
            }
            router.refresh();
          })
        }
        label="WhatsApp messages"
        description={
          byReply
            ? `They replied STOP ${timeAgo(optedOutAt)}. They can reply START to get messages again.`
            : on
              ? 'Gets your offers, booking reminders and receipts on WhatsApp.'
              : 'Won’t get any WhatsApp messages from Sanwaro.'
        }
        disabled={!canManage || pending || byReply}
      />
      {canManage && (
        <Button
          size="sm"
          variant="secondary"
          icon="ChatBubbleOvalLeftEllipsisIcon"
          className="mt-3"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await openChatAction(customerId);
              if (!res.ok) return setError(res.error);
              router.push(`/partner/dashboard/whatsapp/inbox?t=${res.id}`);
            })
          }
        >
          Message on WhatsApp
        </Button>
      )}
      {error && <p className="mt-2 text-sm font-medium text-danger-foreground">{error}</p>}
    </div>
  );
}
