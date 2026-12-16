'use client';

import { useState, useTransition } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { chooseBasicTeamAction } from './actions';

export interface PickRow {
  userId: string;
  name: string;
  jobTitle: string;
  role: 'STAFF' | 'RECEPTION';
  working: boolean;
}

/**
 * Shown on Basic when the team is bigger than Basic allows: the owner picks which service staff
 * keep working. Nobody is removed; paused people come back on Pro.
 */
export default function BasicTeamPicker({ rows, max }: { rows: PickRow[]; max: number }) {
  const service = rows.filter((r) => r.role === 'STAFF');
  const desk = rows.filter((r) => r.role === 'RECEPTION');
  const [keep, setKeep] = useState<string[]>(service.filter((r) => r.working).map((r) => r.userId));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const toggle = (id: string) =>
    setKeep((k) => (k.includes(id) ? k.filter((x) => x !== id) : k.length < max ? [...k, id] : k));

  return (
    <Card className="mt-6 border-warning">
      <h2 className="font-display text-xl font-semibold text-foreground">Who works on Basic</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Basic allows up to {max} service staff. Choose who keeps working; the others are paused
        (they can’t sign in or take bookings, and their history stays). Everyone comes back on Pro.
        {desk.length > 0 &&
          ` Front desk accounts (${desk.map((d) => d.name).join(', ')}) are part of Pro.`}
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {service.map((r) => {
          const on = keep.includes(r.userId);
          return (
            <li key={r.userId}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-2.5 hover:bg-muted">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={on}
                  disabled={!on && keep.length >= max}
                  onChange={() => toggle(r.userId)}
                />
                <span className="font-semibold text-foreground">{r.name}</span>
                <span className="text-sm text-muted-foreground">{r.jobTitle}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await chooseBasicTeamAction(keep);
              setMsg(
                r.ok
                  ? { ok: true, text: 'Saved. Paused people can’t sign in until you’re on Pro.' }
                  : { ok: false, text: r.error }
              );
            })
          }
        >
          {pending ? 'Saving…' : `Keep these ${keep.length}`}
        </Button>
        <Button variant="secondary" href="/partner/dashboard/plan">
          Upgrade to Pro: keep everyone
        </Button>
        {msg && (
          <span
            role="status"
            className={
              msg.ok ? 'text-sm text-success-foreground' : 'text-sm text-danger-foreground'
            }
          >
            {msg.text}
          </span>
        )}
      </div>
    </Card>
  );
}
