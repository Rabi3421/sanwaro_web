'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { resendLoginAction } from './actions';

/** Sends the owner their login again, optionally to a corrected email. */
export default function ResendLogin({
  id,
  email,
  activated,
}: {
  id: string;
  email: string;
  activated: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(email);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const changed = value.trim().toLowerCase() !== email.toLowerCase();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await resendLoginAction(id, changed ? value : '');
          if (!res.ok) return setMsg({ text: res.error, bad: true });
          setMsg({ text: `Sent to ${value.trim()}.` });
          router.refresh();
        });
      }}
    >
      <Input
        label="Owner’s email"
        type="email"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        hint={
          changed
            ? 'Their login ID changes to this email.'
            : activated
              ? 'They get a sign-in link.'
              : 'They get a new link to set their password; older links stop working.'
        }
      />
      {msg && (
        <p
          role="status"
          className={
            msg.bad
              ? 'rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground'
              : 'rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground'
          }
        >
          {msg.text}
        </p>
      )}
      <Button type="submit" variant="secondary" icon="EnvelopeIcon" fullWidth disabled={pending}>
        {pending ? 'Sending…' : changed ? 'Change email & send login' : 'Resend login email'}
      </Button>
    </form>
  );
}
