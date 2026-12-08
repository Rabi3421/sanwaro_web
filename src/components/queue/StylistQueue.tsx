'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { estimateQueue, formatWait } from '@/lib/queue';
import type { QueueBoard } from '@/server/queue';
import { callNextAction, finishServiceAction } from '@/server/queue-actions';
import AddWalkIn from './AddWalkIn';
import { minutesSince, useLiveQueue } from './share';

/** A stylist's phone screen: who's in my chair, who's next, one big button. */
export default function StylistQueue({
  board,
  meId,
  salonName,
}: {
  board: QueueBoard;
  meId: string;
  salonName: string;
}) {
  const now = useLiveQueue(board.now, 10_000);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const me = board.stylists.find((s) => s.userId === meId);
  const { estimates } = useMemo(
    () => estimateQueue(board.stylists, board.waiting, now),
    [board, now]
  );
  const mine = board.waiting.filter((w) => estimates.get(w.id)?.stylistId === meId);
  const next = board.waiting.find((w) => w.staffId === null || w.staffId === meId);
  const doneToday = board.finished.filter((e) => e.status === 'COMPLETED' && e.staffId === meId);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? 'Something went wrong.');
      router.refresh();
    });

  if (!me) {
    return (
      <Card>
        <p className="font-semibold text-foreground">You’re not taking customers in the queue.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Ask the owner to set your role to Stylist.
        </p>
      </Card>
    );
  }

  const cur = me.serving;
  const elapsed = minutesSince(cur?.startedAt ?? null, now);

  return (
    <div className="space-y-5">
      <Card padding="lg" className={cn(cur && 'border-primary')}>
        {cur ? (
          <>
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">
              In your chair
            </p>
            <p className="mt-2 font-display text-5xl font-semibold text-foreground">#{cur.token}</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{cur.customerName}</p>
            <p className="text-muted-foreground">{cur.services.join(', ')}</p>
            <p
              className={cn(
                'mt-3 text-sm',
                elapsed > cur.durationMin
                  ? 'font-semibold text-warning-foreground'
                  : 'text-muted-foreground'
              )}
            >
              {elapsed} of {cur.durationMin} min
            </p>
            <Button
              className="mt-6"
              size="lg"
              fullWidth
              icon="CheckIcon"
              disabled={pending}
              onClick={() => run(() => finishServiceAction(cur.id))}
            >
              Done · ₹{cur.priceInr}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold uppercase tracking-wider text-success">
              You’re free
            </p>
            <p className="mt-2 text-lg text-foreground">
              {next ? (
                <>
                  Next is{' '}
                  <span className="font-bold">
                    #{next.token} {next.customerName}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {next.services.join(', ')}
                  </span>
                </>
              ) : (
                'Nobody is waiting right now.'
              )}
            </p>
            <Button
              className="mt-6"
              size="lg"
              fullWidth
              icon="ArrowRightCircleIcon"
              disabled={pending || !next}
              onClick={() => run(() => callNextAction(meId))}
            >
              {next ? `Call #${next.token}` : 'Waiting for walk-ins'}
            </Button>
          </>
        )}
        {error && (
          <p className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground">
            {error}
          </p>
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-foreground">Likely yours next</h2>
          <span className="text-sm text-muted-foreground">
            {board.waiting.length} waiting in total
          </span>
        </div>
        {mine.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No one yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {mine.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-3">
                <span className="text-foreground">
                  <span className="font-bold">#{w.token}</span> {w.customerName}
                  <span className="block text-sm text-muted-foreground">
                    {w.services.join(', ')}
                  </span>
                </span>
                <span className="whitespace-nowrap text-sm text-muted-foreground">
                  {formatWait(estimates.get(w.id)!.waitMin)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex items-center justify-between rounded-2xl bg-muted px-5 py-4 text-sm">
        <span className="text-foreground">
          Served today: <span className="font-bold">{doneToday.length}</span>
        </span>
        <Button size="sm" variant="secondary" icon="PlusIcon" onClick={() => setAdding(true)}>
          Add walk-in
        </Button>
      </div>

      <AddWalkIn
        open={adding}
        onClose={() => setAdding(false)}
        board={board}
        now={now}
        salonName={salonName}
      />
    </div>
  );
}
