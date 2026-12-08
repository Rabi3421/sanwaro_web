'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { verifyAction } from './actions';

export default function TwoStepForm({ next }: { next: string }) {
  const [kind, setKind] = useState<'app' | 'recovery'>('app');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (remaining !== null) {
    return (
      <div className="mt-6 space-y-4">
        <p
          role="status"
          className={
            remaining <= 3
              ? 'rounded-xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning-foreground'
              : 'rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground'
          }
        >
          Signed in with a recovery code. You have {remaining} left.
          {remaining <= 3 && ' Make new ones in Security soon.'}
        </p>
        <Button size="lg" fullWidth onClick={() => router.replace(next)}>
          Continue
        </Button>
      </div>
    );
  }

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await verifyAction(code, kind, next);
          if (!res) return;
          if (!res.ok) return setError(res.error);
          if ('remaining' in res && typeof res.remaining === 'number') setRemaining(res.remaining);
        });
      }}
    >
      {kind === 'app' ? (
        <Input
          key="app"
          label="6-digit code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="123 456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
          className="text-center font-display text-2xl tracking-[0.3em]"
          required
          autoFocus
        />
      ) : (
        <Input
          key="recovery"
          label="Recovery code"
          name="recovery"
          autoComplete="off"
          placeholder="abcd-efgh"
          hint="One of the codes you saved when you set up two-step sign-in. Each works once."
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
          autoFocus
        />
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? 'Checking…' : 'Verify'}
      </Button>
      <button
        type="button"
        onClick={() => {
          setKind(kind === 'app' ? 'recovery' : 'app');
          setCode('');
          setError(null);
        }}
        className="text-sm font-semibold text-primary hover:text-primary-dark"
      >
        {kind === 'app' ? 'Lost your phone? Use a recovery code' : 'Use the app code instead'}
      </button>
    </form>
  );
}
