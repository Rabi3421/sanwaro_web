'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { sendTestEmailAction } from '../actions';

export default function TestEmail({ initial }: { initial: string }) {
  const router = useRouter();
  const [to, setTo] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await sendTestEmailAction(to);
          if (!res.ok) setMsg({ text: res.error, bad: true });
          else
            setMsg({
              text:
                res.status === 'SENT'
                  ? `Sent. Check ${to.trim()} (and its spam folder).`
                  : 'No email provider is set up, so it was printed to the server log.',
            });
          router.refresh();
        });
      }}
    >
      <Input
        label="Send a test email to"
        type="email"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        containerClassName="flex-1"
      />
      <Button type="submit" icon="PaperAirplaneIcon" disabled={pending}>
        {pending ? 'Sending…' : 'Send test'}
      </Button>
      {msg && (
        <p
          role="status"
          className={`text-sm font-medium sm:basis-full ${msg.bad ? 'text-danger-foreground' : 'text-success-foreground'}`}
        >
          {msg.text}
        </p>
      )}
    </form>
  );
}
