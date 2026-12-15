'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { passwordLogin, sendLoginCode, verifyLoginCode } from './actions';

type Method = 'phone' | 'password';

export default function LoginForm({
  next,
  initialMethod,
}: {
  next?: string;
  initialMethod: Method;
}) {
  const [method, setMethod] = useState<Method>(initialMethod);

  return (
    <div className="mt-8">
      <div
        role="tablist"
        aria-label="Sign in method"
        className="grid grid-cols-2 rounded-full bg-muted p-1"
      >
        {(
          [
            ['phone', 'Mobile number'],
            ['password', 'Login ID & password'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={method === key}
            onClick={() => setMethod(key)}
            className={cn(
              'h-10 rounded-full text-sm font-semibold transition-colors',
              method === key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {method === 'phone' ? <PhoneLogin next={next} /> : <PasswordLogin next={next} />}
      </div>

      <p className="mt-8 border-t border-border pt-6 text-sm text-muted-foreground">
        Own a salon?{' '}
        <Link
          href="/partner/register"
          className="font-semibold text-primary hover:text-primary-dark"
        >
          List it on Sanwaro for free
        </Link>
      </p>
    </div>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
    >
      {children}
    </p>
  );
}

export function PhoneLogin({ next }: { next?: string }) {
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [pending, start] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = () =>
    start(async () => {
      setError(null);
      const res = await sendLoginCode(phone);
      if (!res.ok) return setError(res.error);
      setSentTo(res.phone ?? phone);
      setDevCode(res.devCode);
      setCode('');
      setCooldown(30);
      setTimeout(() => codeRef.current?.focus(), 50);
    });

  const verify = () =>
    start(async () => {
      setError(null);
      const res = await verifyLoginCode(sentTo ?? phone, code, next);
      // On success the server redirects; we only get here on failure.
      if (res && !res.ok) setError(res.error);
    });

  if (!sentTo) {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Input
          label="Mobile number"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          icon="DevicePhoneMobileIcon"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          hint="We’ll send a 6-digit code by SMS."
          required
          autoFocus
        />
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" size="lg" fullWidth disabled={pending}>
          {pending ? 'Sending…' : 'Send code'}
        </Button>
      </form>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        verify();
      }}
    >
      <p className="text-sm text-muted-foreground">
        Code sent to{' '}
        <span className="font-semibold text-foreground">{sentTo.replace(/^\+91/, '+91 ')}</span>{' '}
        <button
          type="button"
          className="font-semibold text-primary hover:text-primary-dark"
          onClick={() => {
            setSentTo(null);
            setError(null);
          }}
        >
          Change
        </button>
      </p>
      <Input
        ref={codeRef}
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="••••••"
        className="text-center text-xl font-semibold tracking-[0.5em]"
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(v);
        }}
        required
      />
      {devCode && (
        <p className="rounded-xl border border-dashed border-gold bg-cream px-4 py-2 text-xs text-warning-foreground">
          Development mode, no SMS sent. Your code is{' '}
          <strong className="tracking-widest">{devCode}</strong>
        </p>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" size="lg" fullWidth disabled={pending || code.length !== 6}>
        {pending ? 'Checking…' : 'Verify & continue'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Didn’t get it?{' '}
        {cooldown > 0 ? (
          <span>Resend in {cooldown}s</span>
        ) : (
          <button
            type="button"
            onClick={send}
            disabled={pending}
            className="font-semibold text-primary hover:text-primary-dark"
          >
            Send again
          </button>
        )}
      </p>
    </form>
  );
}

function PasswordLogin({ next }: { next?: string }) {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const isStaffId = id.length > 0 && !id.includes('@');

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await passwordLogin(id, secret, next);
          if (res && !res.ok) setError(res.error);
        });
      }}
    >
      <Input
        label="Email or Staff ID"
        name="username"
        autoComplete="username"
        placeholder="you@email.com or RAJU-S01"
        icon="UserCircleIcon"
        value={id}
        onChange={(e) => setId(e.target.value)}
        required
        autoFocus
      />
      <Input
        label={isStaffId ? 'PIN' : 'Password'}
        name="password"
        type="password"
        inputMode={isStaffId ? 'numeric' : undefined}
        autoComplete="current-password"
        icon="LockClosedIcon"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        required
      />
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
      <p className="text-sm text-muted-foreground">
        <Link
          href={
            id.includes('@')
              ? `/forgot-password?email=${encodeURIComponent(id.trim())}`
              : '/forgot-password'
          }
          className="font-semibold text-primary-dark hover:underline"
        >
          Forgot your password?
        </Link>{' '}
        Staff with a Staff ID: ask your salon owner for a new PIN.
      </p>
    </form>
  );
}
