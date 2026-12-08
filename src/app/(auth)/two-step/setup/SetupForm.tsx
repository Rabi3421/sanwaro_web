'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import RecoveryCodes from '@/components/admin/RecoveryCodes';
import { confirmSetupAction } from '../actions';

export default function SetupForm({
  qr,
  secretKey,
  next,
}: {
  qr: string;
  secretKey: string;
  next: string;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (codes) {
    return (
      <div className="mt-6 space-y-5">
        <p
          role="status"
          className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground"
        >
          Two-step sign-in is on.
        </p>
        <RecoveryCodes codes={codes} />
        <Button size="lg" fullWidth onClick={() => router.replace(next)}>
          I’ve saved them, continue
        </Button>
      </div>
    );
  }

  return (
    <ol className="mt-6 space-y-6">
      <li>
        <p className="font-bold text-foreground">1. Get an authenticator app</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Google Authenticator, Microsoft Authenticator or any app that shows 6-digit codes.
        </p>
      </li>
      <li>
        <p className="font-bold text-foreground">2. Scan this code with the app</p>
        <div className="mt-3 flex flex-wrap items-center gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qr}
            alt="QR code to add Sanwaro to your authenticator app"
            width={176}
            height={176}
            className="rounded-xl border border-border bg-white p-2"
          />
          <div className="min-w-0 flex-1 text-sm text-muted-foreground">
            Can’t scan? Choose “Enter a setup key” in the app and type:
            <p
              data-testid="setup-key"
              className="mt-2 select-all break-words rounded-lg bg-muted px-3 py-2 font-mono text-sm font-semibold tracking-wider text-foreground"
            >
              {secretKey}
            </p>
          </div>
        </div>
      </li>
      <li>
        <p className="font-bold text-foreground">3. Type the code the app shows</p>
        <form
          className="mt-3 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const res = await confirmSetupAction(code);
              if (!res.ok) return setError(res.error);
              setCodes(res.codes);
            });
          }}
        >
          <Input
            label="6-digit code"
            hideLabel
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123 456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
            className="text-center font-display text-2xl tracking-[0.3em]"
            required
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
            {pending ? 'Checking…' : 'Turn on two-step sign-in'}
          </Button>
        </form>
      </li>
    </ol>
  );
}
