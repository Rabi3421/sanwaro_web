'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { estimateQueue, formatWait, pickStylist } from '@/lib/queue';
import type { QueueBoard } from '@/server/queue';
import { addWalkInAction } from '@/server/queue-actions';
import { trackingLink, whatsappLink } from './share';

interface Issued {
  token: number;
  trackCode: string;
  waitMin: number | null;
  name: string;
  phone: string;
}

export default function AddWalkIn({
  open,
  onClose,
  board,
  now,
  salonName,
}: {
  open: boolean;
  onClose: () => void;
  board: QueueBoard;
  now: number;
  salonName: string;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [staffId, setStaffId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [pending, start] = useTransition();

  const chosen = board.services.filter((s) => picked.includes(s.id));
  const total = chosen.reduce((a, s) => a + s.priceInr, 0);
  const minutes = chosen.reduce((a, s) => a + s.durationMin, 0);

  // When would this new customer start with each stylist, after everyone already waiting?
  const options = useMemo(() => {
    const { freeAt } = estimateQueue(board.stylists, board.waiting, now);
    const wait = (id: string) => Math.max(0, Math.round((freeAt.get(id)! - now) / 60_000));
    const fastest = pickStylist(freeAt, null);
    return {
      fastest: fastest ? { id: fastest, wait: wait(fastest) } : null,
      // Someone off for the rest of today can't be picked.
      each: board.stylists
        .filter((s) => freeAt.has(s.userId))
        .map((s) => ({ id: s.userId, name: s.name, wait: wait(s.userId) })),
    };
  }, [board, now]);

  const reset = () => {
    setPicked([]);
    setName('');
    setPhone('');
    setStaffId(null);
    setError(null);
    setIssued(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await addWalkInAction({ serviceIds: picked, name, phone, staffId });
      if (!res.ok) return setError(res.error);
      setIssued({ token: res.token, trackCode: res.trackCode, waitMin: res.waitMin, name, phone });
    });

  if (issued) {
    const link = trackingLink(issued.trackCode);
    const message = `Hi${issued.name ? ` ${issued.name.split(' ')[0]}` : ''}, your token at ${salonName} is #${issued.token}.${
      issued.waitMin !== null ? ` Estimated wait: ${formatWait(issued.waitMin)}.` : ''
    } See your place in the queue live: ${link}`;
    return (
      <Modal
        open={open}
        onClose={close}
        size="sm"
        title="Token issued"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={reset}>
              Add another
            </Button>
            {issued.phone ? (
              <Button
                href={whatsappLink(issued.phone, message)}
                target="_blank"
                rel="noreferrer"
                icon="ChatBubbleLeftRightIcon"
              >
                Send on WhatsApp
              </Button>
            ) : (
              <Button onClick={close}>Done</Button>
            )}
          </div>
        }
      >
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Token
          </p>
          <p className="font-display text-7xl font-semibold text-primary">{issued.token}</p>
          <p className="mt-2 text-foreground">
            {issued.waitMin === null
              ? 'No stylist is taking customers yet'
              : `Estimated wait ${formatWait(issued.waitMin)}`}
          </p>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(link)}
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-dark"
          >
            <Icon name="LinkIcon" size={16} /> Copy live tracking link
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Add walk-in"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {chosen.length ? (
              <>
                <span className="font-bold text-foreground">₹{total}</span> · {minutes} min
              </>
            ) : (
              'Pick services'
            )}
          </p>
          <Button onClick={submit} disabled={pending || chosen.length === 0} icon="TicketIcon">
            {pending ? 'Adding…' : 'Give token'}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <fieldset>
          <legend className="text-sm font-semibold text-foreground">Services</legend>
          {board.services.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              No services yet. The owner can add them under Services.
            </p>
          ) : (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {board.services.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((p) => (on ? p.filter((x) => x !== s.id) : [...p, s.id]))
                    }
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
                      on ? 'border-primary bg-primary-soft' : 'border-border hover:border-primary'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          'flex h-5 w-5 items-center justify-center rounded-md border',
                          on ? 'border-primary bg-primary text-white' : 'border-border'
                        )}
                      >
                        {on && <Icon name="CheckIcon" size={14} />}
                      </span>
                      <span className="font-semibold text-foreground">{s.name}</span>
                    </span>
                    <span className="whitespace-nowrap text-sm text-muted-foreground">
                      ₹{s.priceInr} · {s.durationMin}m
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Name (optional)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Customer name"
          />
          <Input
            label="Mobile (optional)"
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="98765 43210"
            hint="To send their token on WhatsApp and remember them next time."
          />
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-foreground">Stylist</legend>
          {board.stylists.length === 0 ? (
            <p className="mt-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
              Nobody is taking customers yet. The token is still issued; add stylists on the Staff
              page.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              <StylistChoice
                active={staffId === null}
                onClick={() => setStaffId(null)}
                title="First free"
                sub={
                  options.fastest
                    ? `${formatWait(options.fastest.wait)} · likely ${
                        board.stylists
                          .find((s) => s.userId === options.fastest!.id)
                          ?.name.split(' ')[0]
                      }`
                    : ''
                }
              />
              {options.each.map((o) => (
                <StylistChoice
                  key={o.id}
                  active={staffId === o.id}
                  onClick={() => setStaffId(o.id)}
                  title={o.name.split(' ')[0]}
                  sub={formatWait(o.wait)}
                />
              ))}
            </div>
          )}
        </fieldset>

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

function StylistChoice({
  active,
  onClick,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-xl border px-4 py-2 text-left transition-colors',
        active ? 'border-primary bg-primary-soft' : 'border-border hover:border-primary'
      )}
    >
      <span className="block text-sm font-bold text-foreground">{title}</span>
      <span className="block text-xs text-muted-foreground">{sub}</span>
    </button>
  );
}
