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
import { updateCustomerAction } from './actions';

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
};

export default function CustomerPanel({ customer: c, closeHref }: Props) {
  const [name, setName] = useState(c.name);
  const [notes, setNotes] = useState(c.notes);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const dirty = name !== c.name || notes !== c.notes;
  const done = c.visits.filter((v) => v.status === 'COMPLETED');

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

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Mini label="Visits" value={String(done.length)} />
        <Mini label="Spent" value={inr(c.spent)} />
        <Mini label="Last visit" value={done[0] ? timeAgo(done[0].date) : '—'} />
      </div>
      {c.favouriteStylist && (
        <p className="mt-3 text-sm text-muted-foreground">
          Usually goes to{' '}
          <span className="font-semibold text-foreground">{c.favouriteStylist}</span>
        </p>
      )}
      {c.waPhone && (
        <Button
          className="mt-4"
          size="sm"
          variant="secondary"
          icon="ChatBubbleLeftRightIcon"
          href={`https://wa.me/${c.waPhone}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </Button>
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

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted px-2 py-2.5">
      <p className="truncate font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
