'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { saveClientNoteAction } from '../actions';

export default function NotesEditor({
  customerId,
  initial,
}: {
  customerId: string;
  initial: string;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await saveClientNoteAction(customerId, notes);
          if (!res.ok) return setMsg({ text: res.error, bad: true });
          setMsg({ text: 'Saved. The whole team sees it.' });
          router.refresh();
        });
      }}
    >
      <Textarea
        label="Team notes"
        value={notes}
        maxLength={1000}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Preferred style, clipper number, allergies, likes to chat…"
        className="min-h-[96px]"
      />
      <div className="flex items-center justify-end gap-3">
        {msg && (
          <span
            className={`text-sm font-semibold ${msg.bad ? 'text-danger-foreground' : 'text-success-foreground'}`}
          >
            {msg.text}
          </span>
        )}
        <Button type="submit" size="sm" disabled={pending || notes === initial}>
          {pending ? 'Saving…' : 'Save notes'}
        </Button>
      </div>
    </form>
  );
}
