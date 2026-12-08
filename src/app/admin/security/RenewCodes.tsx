'use client';

import React, { useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import RecoveryCodes from '@/components/admin/RecoveryCodes';
import { renewCodesAction } from '@/app/(auth)/two-step/actions';

export default function RenewCodes() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  if (codes)
    return (
      <div className="mt-4">
        <RecoveryCodes codes={codes} />
      </div>
    );
  if (!open)
    return (
      <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
        Make new recovery codes
      </Button>
    );
  return (
    <form
      className="mt-4 max-w-sm space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await renewCodesAction(code);
          if (!res.ok) return setError(res.error);
          setCodes(res.codes);
        });
      }}
    >
      <Input
        label="Code from your app"
        hint="Your old recovery codes stop working."
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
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
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Checking…' : 'Make new codes'}
        </Button>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
