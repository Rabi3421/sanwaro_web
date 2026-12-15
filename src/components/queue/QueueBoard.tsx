'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/ui/Avatar';
import Badge, { type BadgeTone } from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { estimateQueue, formatWait, type QueueEntry, type QueueStatus } from '@/lib/queue';
import type { StaffColorIndex } from '@/types/partner';
import type { QueueBoard as Board } from '@/server/queue';
import {
  callNextAction,
  closeEntryAction,
  reopenEntryAction,
  startServiceAction,
  voidBillAction,
} from '@/server/queue-actions';
import Modal from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import AddWalkIn from './AddWalkIn';
import BillDialog, { receiptLink } from './BillDialog';
import { minutesSince, trackingLink, useLiveQueue, whatsappLink } from './share';

const doneTone: Partial<Record<QueueStatus, { tone: BadgeTone; label: string }>> = {
  COMPLETED: { tone: 'success', label: 'Done' },
  CANCELLED: { tone: 'outline', label: 'Cancelled' },
  NO_SHOW: { tone: 'noshow', label: 'No-show' },
};

/** Front-desk view for the owner and reception: stylists on top, waiting line below. */
export default function QueueBoard({
  board,
  salonName,
  canReopen,
  lockPrices = false,
  canVoid = false,
  header,
}: {
  board: Board;
  salonName: string;
  canReopen: boolean;
  /** The team bills at menu prices unless the owner allows otherwise. */
  lockPrices?: boolean;
  /** Owner only: cancel a paid bill. */
  canVoid?: boolean;
  header?: React.ReactNode;
}) {
  const now = useLiveQueue(board.now);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [billing, setBilling] = useState<QueueEntry | null>(null);
  const [voiding, setVoiding] = useState<QueueEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const { estimates } = useMemo(
    () => estimateQueue(board.stylists, board.waiting, now),
    [board, now]
  );
  const colorOf = (id: string | null) =>
    ((Math.max(
      0,
      board.stylists.findIndex((s) => s.userId === id)
    ) %
      6) +
      1) as StaffColorIndex;
  const nameOf = (id: string | null) =>
    board.stylists.find((s) => s.userId === id)?.name.split(' ')[0] ?? 'Stylist';
  const freeStylists = board.stylists.filter((s) => !s.serving && !s.away);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? 'Something went wrong.');
      router.refresh();
    });

  const served = board.finished.filter((e) => e.status === 'COMPLETED');
  const t = board.takings;
  const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Walk-in queue</h1>
          <p className="mt-1 text-muted-foreground">
            {board.waiting.length} waiting · {board.stylists.filter((s) => s.serving).length} in
            service · {served.length} done today
          </p>
          {t.bills > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{inr(t.total)} collected</span> · Cash{' '}
              {inr(t.cash)} · UPI {inr(t.upi)}
              {t.card > 0 && ` · Card ${inr(t.card)}`}
            </p>
          )}
        </div>
        <Button size="lg" icon="PlusIcon" onClick={() => setAdding(true)}>
          Add walk-in
        </Button>
      </div>

      {header}

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}

      {/* Stylists */}
      {board.stylists.length === 0 ? (
        <Card className="mt-6 border-warning bg-warning-soft">
          <p className="font-semibold text-warning-foreground">Nobody is taking customers yet</p>
          <p className="mt-1 text-sm text-warning-foreground">
            Add stylists on the Staff page, or if you cut hair yourself, switch on “I also serve
            customers”.
          </p>
        </Card>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {board.stylists.map((s) => {
            const cur = s.serving;
            const next = board.waiting.find((w) => w.staffId === null || w.staffId === s.userId);
            const elapsed = minutesSince(cur?.startedAt ?? null, now);
            const late = cur ? elapsed > cur.durationMin : false;
            return (
              <Card key={s.userId} className={cn(cur ? 'border-primary' : '')}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Avatar name={s.name} size="sm" colorIndex={colorOf(s.userId)} />
                    <span className="font-bold text-foreground">{s.name.split(' ')[0]}</span>
                  </div>
                  {cur ? (
                    <Badge tone="primary" dot>
                      Busy
                    </Badge>
                  ) : s.away ? (
                    <Badge tone="warning" dot>
                      {s.away.label} ·{' '}
                      {s.away.backAt
                        ? `back ${new Date(s.away.backAt).toLocaleTimeString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}`
                        : 'off today'}
                    </Badge>
                  ) : (
                    <Badge tone="success" dot>
                      Free
                    </Badge>
                  )}
                </div>
                {cur ? (
                  <div className="mt-4">
                    <p className="text-sm text-muted-foreground">
                      <span className="font-display text-2xl font-semibold text-foreground">
                        #{cur.token}
                      </span>{' '}
                      {cur.customerName}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">
                      {cur.services.join(', ')}
                    </p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn('h-full rounded-full', late ? 'bg-warning' : 'bg-primary')}
                        style={{
                          width: `${Math.min(100, (elapsed / Math.max(1, cur.durationMin)) * 100)}%`,
                        }}
                      />
                    </div>
                    <p
                      className={cn(
                        'mt-1 text-xs',
                        late ? 'font-semibold text-warning-foreground' : 'text-muted-foreground'
                      )}
                    >
                      {elapsed} of {cur.durationMin} min{late && ' · running late'}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <Button
                        size="sm"
                        icon="CheckIcon"
                        disabled={pending}
                        onClick={() => setBilling(cur)}
                      >
                        Done · bill ₹{cur.priceInr}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => run(() => closeEntryAction(cur.id, 'CANCELLED'))}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4">
                    <p className="text-sm text-muted-foreground">
                      {next
                        ? `Next: #${next.token} ${next.customerName}`
                        : 'Nobody waiting for them'}
                    </p>
                    <Button
                      className="mt-3"
                      size="sm"
                      variant={next ? 'primary' : 'secondary'}
                      icon="ArrowRightCircleIcon"
                      disabled={pending || !next}
                      onClick={() => run(() => callNextAction(s.userId))}
                    >
                      {next ? `Start #${next.token}` : 'Waiting for walk-ins'}
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Finished but not paid yet (e.g. the stylist tapped Done on their phone) */}
      {board.toBill.length > 0 && (
        <Card padding="none" className="mt-6 overflow-hidden border-gold">
          <div className="flex items-center justify-between border-b border-border bg-cream px-5 py-3">
            <h2 className="font-bold text-foreground">To bill ({board.toBill.length})</h2>
            <span className="text-sm text-muted-foreground">Finished, waiting to pay</span>
          </div>
          <ul className="divide-y divide-border">
            {board.toBill.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
                <span className="w-10 font-display text-xl font-semibold text-foreground">
                  #{e.token}
                </span>
                <span className="min-w-0 flex-1 text-foreground">
                  <span className="font-bold">{e.customerName}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {e.services.join(', ')} · {nameOf(e.staffId)}
                  </span>
                </span>
                <Button size="sm" icon="BanknotesIcon" onClick={() => setBilling(e)}>
                  Bill {inr(e.priceInr)}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Waiting line */}
      <Card padding="none" className="mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="font-bold text-foreground">Waiting</h2>
          <span className="text-sm text-muted-foreground">Updates every few seconds</span>
        </div>
        {board.waiting.length === 0 ? (
          <p className="px-5 py-10 text-center text-muted-foreground">
            No one is waiting. Tap “Add walk-in” when a customer arrives.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {board.waiting.map((w) => (
              <WaitingRow
                key={w.id}
                entry={w}
                salonName={salonName}
                waited={minutesSince(w.checkedInAt, now)}
                estimate={estimates.get(w.id)}
                preferred={w.staffId ? nameOf(w.staffId) : null}
                likely={estimates.get(w.id) ? nameOf(estimates.get(w.id)!.stylistId) : null}
                freeStylists={freeStylists.map((s) => ({
                  id: s.userId,
                  name: s.name.split(' ')[0],
                }))}
                pending={pending}
                onStart={(stylistId) => run(() => startServiceAction(w.id, stylistId))}
                onClose={(outcome) => run(() => closeEntryAction(w.id, outcome))}
              />
            ))}
          </ul>
        )}
      </Card>

      {/* Finished today */}
      {board.finished.length > 0 && (
        <div className="mt-6">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <Icon name={showDone ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={16} />
            Finished today ({board.finished.length})
          </button>
          {showDone && (
            <Card padding="none" className="mt-3 overflow-hidden">
              <ul className="divide-y divide-border text-sm">
                {board.finished.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <span className="w-10 font-bold text-foreground">#{e.token}</span>
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {e.customerName}{' '}
                      <span className="text-muted-foreground">· {e.services.join(', ')}</span>
                    </span>
                    {e.status === 'COMPLETED' && (
                      <span className="text-muted-foreground">
                        {nameOf(e.staffId)} ·{' '}
                        {e.bill ? (
                          <a
                            href={receiptLink(e.bill.receiptCode)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            Bill #{e.bill.billNo} · {inr(e.bill.total)} · {e.bill.mode}
                          </a>
                        ) : (
                          'not paid yet'
                        )}
                      </span>
                    )}
                    <Badge
                      tone={
                        e.status === 'COMPLETED' && !e.bill
                          ? 'gold'
                          : (doneTone[e.status]?.tone ?? 'neutral')
                      }
                      size="sm"
                    >
                      {e.status === 'COMPLETED'
                        ? e.bill
                          ? 'Paid'
                          : 'To bill'
                        : (doneTone[e.status]?.label ?? e.status)}
                    </Badge>
                    {canVoid && e.bill && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => setVoiding(e)}
                        className="text-xs font-semibold text-danger-foreground hover:underline"
                      >
                        Void bill
                      </button>
                    )}
                    {canReopen && !e.bill && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => reopenEntryAction(e.id))}
                        className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Undo
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <BillDialog
        lockPrices={lockPrices}
        entry={billing}
        board={board}
        stylistName={billing ? nameOf(billing.staffId) : null}
        onClose={() => setBilling(null)}
        onDone={() => {
          setBilling(null);
          router.refresh();
        }}
      />

      <VoidDialog
        entry={voiding}
        onClose={() => setVoiding(null)}
        onDone={() => {
          setVoiding(null);
          router.refresh();
        }}
      />

      <AddWalkIn
        open={adding}
        onClose={() => setAdding(false)}
        board={board}
        now={now}
        salonName={salonName}
      />
    </>
  );
}

function WaitingRow({
  entry: w,
  salonName,
  waited,
  estimate,
  preferred,
  likely,
  freeStylists,
  pending,
  onStart,
  onClose,
}: {
  entry: QueueEntry;
  salonName: string;
  waited: number;
  estimate?: { waitMin: number };
  preferred: string | null;
  likely: string | null;
  freeStylists: { id: string; name: string }[];
  pending: boolean;
  onStart: (stylistId: string) => void;
  onClose: (outcome: 'CANCELLED' | 'NO_SHOW') => void;
}) {
  const [menu, setMenu] = useState(false);
  const share =
    w.phone && w.trackCode
      ? whatsappLink(
          w.phone,
          `Your token at ${salonName} is #${w.token}.${estimate ? ` Estimated wait: ${formatWait(estimate.waitMin)}.` : ''} Live queue: ${trackingLink(w.trackCode)}`
        )
      : null;

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
      <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-primary-soft font-display text-xl font-semibold text-primary-dark">
        {w.token}
      </span>
      <div className="min-w-[180px] flex-1">
        <p className="font-bold text-foreground">
          {w.customerName}
          {w.phone && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {w.phone.replace(/^\+91/, '')}
            </span>
          )}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {w.services.join(', ')} · {w.durationMin} min · ₹{w.priceInr}
        </p>
      </div>
      <div className="w-48 text-sm">
        <p className="font-semibold text-foreground">
          {estimate ? formatWait(estimate.waitMin) : '—'}
        </p>
        <p className="text-xs text-muted-foreground">
          {preferred ? `Asked for ${preferred}` : likely ? `Likely ${likely}` : 'Any stylist'} ·
          waited {waited}m
        </p>
      </div>
      <div className="relative flex items-center gap-1">
        {freeStylists.map((s) => (
          <Button
            key={s.id}
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => onStart(s.id)}
          >
            Start with {s.name}
          </Button>
        ))}
        {share && (
          <a
            href={share}
            target="_blank"
            rel="noreferrer"
            aria-label={`Send token ${w.token} on WhatsApp`}
            title="Send token on WhatsApp"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Icon name="ChatBubbleLeftRightIcon" size={18} />
          </a>
        )}
        <button
          type="button"
          aria-label={`More for token ${w.token}`}
          onClick={() => setMenu((m) => !m)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Icon name="EllipsisVerticalIcon" size={18} />
        </button>
        {menu && (
          <div className="absolute right-0 top-10 z-10 w-40 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-card">
            {(
              [
                ['NO_SHOW', 'Didn’t come back'],
                ['CANCELLED', 'Cancel token'],
              ] as const
            ).map(([outcome, label]) => (
              <button
                key={outcome}
                type="button"
                onClick={() => {
                  setMenu(false);
                  onClose(outcome);
                }}
                className="block w-full px-4 py-2 text-left text-sm text-foreground hover:bg-muted"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

function VoidDialog({
  entry,
  onClose,
  onDone,
}: {
  entry: QueueEntry | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!entry?.bill) return null;
  const bill = entry.bill;
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Void bill #${bill.billNo}?`}
      description={`₹${bill.total} for #${entry.token} ${entry.customerName}. The bill stays on record as void, the stylist’s commission is removed, and the visit goes back to “To bill”.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Keep bill
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await voidBillAction(bill.id, reason);
                if (!res.ok) return setError(res.error);
                setReason('');
                onDone();
              })
            }
          >
            {pending ? 'Voiding…' : 'Void bill'}
          </Button>
        </div>
      }
    >
      <Input
        label="Reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="e.g. Wrong price entered"
        error={error ?? undefined}
        autoFocus
      />
    </Modal>
  );
}
