'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card, { CardHeader } from '@/components/ui/Card';
import TimeOffForm from '@/components/schedule/TimeOffForm';
import { cn } from '@/lib/cn';
import { TIME_OFF_STATUS, kindLabel, rangeLabel, type TimeOffStatus } from '@/lib/schedule';
import { cancelMyTimeOffAction, requestTimeOffAction } from './actions';

export interface MyRow {
  id: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  kind: string;
  note: string | null;
  status: TimeOffStatus;
  decisionNote: string | null;
  decidedBy: string | null;
  ended: boolean;
}

export default function MyTimeOff({ today, rows }: { today: string; rows: MyRow[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const [formKey, setFormKey] = useState(0);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Ask for time off" description="The owner gets an email and decides." />
        <div className="mt-4">
          {msg && (
            <p
              role="status"
              className={cn(
                'mb-4 rounded-xl px-4 py-3 text-sm font-medium',
                msg.bad
                  ? 'bg-danger-soft text-danger-foreground'
                  : 'bg-success-soft text-success-foreground'
              )}
            >
              {msg.text}
            </p>
          )}
          <TimeOffForm
            key={formKey}
            today={today}
            submitLabel="Send request"
            pending={pending}
            onSubmit={(v) =>
              start(async () => {
                setMsg(null);
                const res = await requestTimeOffAction(v);
                if (!res.ok) return setMsg({ text: res.error, bad: true });
                setMsg({ text: 'Sent. You’ll get an email when the owner decides.' });
                setFormKey((k) => k + 1);
                router.refresh();
              })
            }
          />
        </div>
      </Card>
      <Card>
        <CardHeader title="Your time off" />
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nothing asked for yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {rows.map((r) => {
              const s = TIME_OFF_STATUS[r.status];
              return (
                <li key={r.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{rangeLabel(r)}</p>
                      <p className="text-xs text-muted-foreground">
                        {kindLabel(r.kind)}
                        {r.note ? ` · ${r.note}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold',
                        s.tone
                      )}
                    >
                      {s.label}
                    </span>
                  </div>
                  {r.decisionNote && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      “{r.decisionNote}”{r.decidedBy ? ` — ${r.decidedBy}` : ''}
                    </p>
                  )}
                  {(r.status === 'PENDING' || r.status === 'APPROVED') && !r.ended && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1 -ml-3"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await cancelMyTimeOffAction(r.id);
                          if (!res.ok) return setMsg({ text: res.error, bad: true });
                          router.refresh();
                        })
                      }
                    >
                      {r.status === 'PENDING' ? 'Withdraw' : 'Cancel'}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
