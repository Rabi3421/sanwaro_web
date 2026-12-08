'use client';

import React, { useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import Card, { CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { changePassword, confirmPhoneChange, sendPhoneChangeCode } from '@/server/account-actions';

function Note({ tone, children }: { tone: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground'
          : 'rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground'
      }
    >
      {children}
    </p>
  );
}

export default function AccountSettings({
  phone,
  email,
  hasPassword,
  canSkipCurrent,
}: {
  phone: string;
  email: string | null;
  hasPassword: boolean;
  /** Signed in by OTP this session, so the current password isn't required. */
  canSkipCurrent: boolean;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PasswordCard email={email} hasPassword={hasPassword} canSkipCurrent={canSkipCurrent} />
      <PhoneCard phone={phone} />
    </div>
  );
}

function PasswordCard({
  email,
  hasPassword,
  canSkipCurrent,
}: {
  email: string | null;
  hasPassword: boolean;
  canSkipCurrent: boolean;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [pending, start] = useTransition();
  const askCurrent = hasPassword && !canSkipCurrent;

  return (
    <Card>
      <CardHeader
        title="Password"
        description={
          email ? `Sign in with ${email} and this password.` : 'Used with your email to sign in.'
        }
      />
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await changePassword(current, next, confirm);
            setMsg(
              res.ok
                ? { tone: 'ok', text: res.message ?? 'Saved' }
                : { tone: 'error', text: res.error }
            );
            if (res.ok) {
              setCurrent('');
              setNext('');
              setConfirm('');
            }
          });
        }}
      >
        {askCurrent && (
          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        )}
        <Input
          label={hasPassword ? 'New password' : 'Create password'}
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <Input
          label="Type it again"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        {msg && <Note tone={msg.tone}>{msg.text}</Note>}
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}
        </Button>
      </form>
    </Card>
  );
}

function PhoneCard({ phone }: { phone: string }) {
  const [newPhone, setNewPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [current, setCurrentPhone] = useState(phone);

  return (
    <Card>
      <CardHeader
        title="Mobile number"
        description={`Currently ${current}. Used for OTP sign in.`}
      />
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setMsg(null);
            if (!sent) {
              const res = await sendPhoneChangeCode(newPhone);
              if (!res.ok) return setMsg({ tone: 'error', text: res.error });
              setSent(true);
              setDevCode(res.devCode);
              return;
            }
            const res = await confirmPhoneChange(newPhone, code);
            if (!res.ok) return setMsg({ tone: 'error', text: res.error });
            setMsg({ tone: 'ok', text: res.message ?? 'Updated' });
            setCurrentPhone(newPhone);
            setSent(false);
            setCode('');
            setNewPhone('');
          });
        }}
      >
        <Input
          label="New mobile number"
          type="tel"
          inputMode="numeric"
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
          disabled={sent}
          required
        />
        {sent && (
          <>
            <Input
              label="Code sent to the new number"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
              autoFocus
            />
            {devCode && (
              <p className="rounded-xl border border-dashed border-gold bg-cream px-4 py-2 text-xs text-warning-foreground">
                Development mode, no SMS sent. Code:{' '}
                <strong className="tracking-widest">{devCode}</strong>
              </p>
            )}
          </>
        )}
        {msg && <Note tone={msg.tone}>{msg.text}</Note>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? 'Please wait…' : sent ? 'Confirm new number' : 'Send code'}
          </Button>
          {sent && (
            <Button
              variant="ghost"
              onClick={() => {
                setSent(false);
                setCode('');
                setMsg(null);
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
