'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { forgotPasswordAction } from './actions';

export default function ForgotForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (sentTo)
    return (
      <div className="mt-6 space-y-4">
        <p className="rounded-2xl bg-success-soft px-5 py-4 text-[15px] text-success-foreground">
          If <b>{sentTo}</b> has a Sanwaro account, we’ve emailed it a link to set a new password.
          It works for 60 minutes.
        </p>
        <p className="text-sm text-muted-foreground">
          Nothing in a few minutes? Check spam, or{' '}
          <button
            type="button"
            className="font-semibold text-primary-dark hover:underline"
            onClick={() => setSentTo(null)}
          >
            try again
          </button>
          . You can always{' '}
          <Link href="/login" className="font-semibold text-primary-dark hover:underline">
            sign in with your mobile number
          </Link>{' '}
          instead.
        </p>
      </div>
    );

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await forgotPasswordAction(email);
          if (!res.ok) return setError(res.error);
          setSentTo(email.trim());
        });
      }}
    >
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        hint="The email your login was sent to."
        required
        autoFocus
      />
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? 'Sending…' : 'Email me a link'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-semibold text-primary-dark hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
