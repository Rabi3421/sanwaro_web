'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { decide } from './actions';

type Decision = 'approve' | 'changes' | 'reject';

const options: { key: Decision; label: string; help: string; placeholder: string }[] = [
  {
    key: 'approve',
    label: 'Approve',
    help: 'Salon goes live and the owner gets an activation link by email.',
    placeholder: 'Optional note, e.g. “Visited shop on 8 Dec”',
  },
  {
    key: 'changes',
    label: 'Changes',
    help: 'The owner can edit and resubmit. Your note is sent to them.',
    placeholder: 'e.g. “Please add a clear photo of the shop front”',
  },
  {
    key: 'reject',
    label: 'Reject',
    help: 'Closes this application. Your reason is sent to the owner.',
    placeholder: 'e.g. “Could not verify the shop at this address”',
  },
];

export default function ReviewPanel({ id, blockers }: { id: string; blockers: string[] }) {
  const [choice, setChoice] = useState<Decision>('approve');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const current = options.find((o) => o.key === choice)!;
  const blocked = choice === 'approve' && blockers.length > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => {
              setChoice(o.key);
              setError(null);
            }}
            className={cn(
              'h-9 rounded-full text-xs font-semibold transition-colors sm:text-sm',
              choice === o.key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{current.help}</p>
      <Textarea
        label={choice === 'approve' ? 'Note (optional)' : 'Message to the owner'}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={current.placeholder}
        className="min-h-[96px]"
      />
      {blocked && (
        <ul className="space-y-1 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
          {blockers.map((b) => (
            <li key={b}>• {b}</li>
          ))}
        </ul>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}
      <Button
        fullWidth
        size="lg"
        variant={choice === 'reject' ? 'danger' : 'primary'}
        disabled={pending || blocked}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await decide(id, choice, note);
            if (!res.ok) return setError(res.error);
            router.refresh();
          })
        }
      >
        {pending
          ? 'Saving…'
          : choice === 'approve'
            ? 'Approve & send login'
            : choice === 'changes'
              ? 'Send back for changes'
              : 'Reject application'}
      </Button>
    </div>
  );
}
