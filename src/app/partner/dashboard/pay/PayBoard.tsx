'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import MonthSwitcher from '@/components/pay/MonthSwitcher';
import PayBreakdown, { BalanceBadge, PaySummary } from '@/components/pay/PayBreakdown';
import { cn } from '@/lib/cn';
import {
  inr,
  monthLabel,
  payLabel,
  PAYOUT_MODES,
  type PayoutKind,
  type PayoutMode,
} from '@/lib/pay';
import type { Payroll, PayrollRow, StaffPayDetail } from '@/server/pay';
import type { StaffColorIndex } from '@/types/partner';
import { recordPayoutAction, voidPayoutAction } from './actions';

const BASE = '/partner/dashboard/pay';

export default function PayBoard({
  payroll,
  detail,
}: {
  payroll: Payroll;
  detail: StaffPayDetail | null;
}) {
  const { month, rows, totals } = payroll;
  const [paying, setPaying] = useState<PayrollRow | null>(null);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();

  const voidEntry = (id: string) => {
    if (!window.confirm('Cancel this payment entry? It stays in the record, crossed out.')) return;
    setVoidingId(id);
    start(async () => {
      const res = await voidPayoutAction(id);
      setVoidingId(null);
      if (!res.ok) return setNotice(res.error);
      router.refresh();
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Staff pay</h1>
          <p className="mt-1 text-muted-foreground">
            Commission from paid bills, monthly salary, and what you’ve paid out.
          </p>
        </div>
        <MonthSwitcher month={month} basePath={BASE} />
      </div>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {notice}
        </p>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Billed by staff" value={inr(totals.sales)} />
        <Stat label="Commission + salary" value={inr(totals.commission + totals.salary)} />
        <Stat label="Paid out" value={inr(totals.paid)} />
        <Stat
          label={totals.balance >= 0 ? 'Still to pay' : 'Paid ahead'}
          value={inr(Math.abs(totals.balance))}
          highlight={totals.balance > 0}
        />
      </div>

      {rows.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            icon="BanknotesIcon"
            title="No staff this month"
            description="Add your team on the Staff page and set how each person is paid."
            action={
              <Button href="/partner/dashboard/staff" icon="UserPlusIcon">
                Go to Staff
              </Button>
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Staff</th>
                <th className="px-3 py-3 text-right font-semibold">Services</th>
                <th className="px-3 py-3 text-right font-semibold">Commission</th>
                <th className="px-3 py-3 text-right font-semibold">Salary</th>
                <th className="px-3 py-3 text-right font-semibold">Paid</th>
                <th className="px-3 py-3 font-semibold">Balance</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r, i) => {
                const open = detail?.row.staffId === r.staffId;
                return (
                  <tr key={r.staffId} className={cn(open && 'bg-primary-soft')}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={r.name}
                          size="sm"
                          colorIndex={((i % 6) + 1) as StaffColorIndex}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">
                            {r.name}
                            {r.removed && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                (left)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">{payLabel(r)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {r.services}
                      <span className="block text-xs text-muted-foreground">{inr(r.sales)}</span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {r.commission > 0 || r.payType !== 'SALARY' ? inr(r.commission) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {r.salary > 0 ? inr(r.salary) : '—'}
                      {r.salary > 0 && r.salaryDays < r.totalDays && (
                        <span className="block text-xs text-muted-foreground">
                          {r.salaryDays}/{r.totalDays} days
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {r.paid > 0 ? inr(r.paid) : '—'}
                      {r.advances > 0 && (
                        <span className="block text-xs text-muted-foreground">
                          incl. {inr(r.advances)} adv.
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <BalanceBadge balance={r.balance} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          href={
                            open
                              ? `${BASE}?month=${month}`
                              : `${BASE}?month=${month}&staff=${r.staffId}`
                          }
                          aria-label={`${open ? 'Hide' : 'Show'} details for ${r.name}`}
                        >
                          {open ? 'Hide' : 'Details'}
                        </Button>
                        <Button size="sm" onClick={() => setPaying(r)}>
                          Pay
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {detail && (
        <section className="mt-8" aria-label={`${detail.row.name}, ${monthLabel(month)}`}>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-foreground">
              {detail.row.name} · {monthLabel(month)}
            </h2>
            <Link
              href={`${BASE}?month=${month}`}
              className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <Icon name="XMarkIcon" size={16} /> Close
            </Link>
          </div>
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <Card>
              <PaySummary row={detail.row} />
              <Button className="mt-4 w-full" onClick={() => setPaying(detail.row)}>
                Record payment
              </Button>
            </Card>
            <PayBreakdown detail={detail} onVoid={voidEntry} voidingId={voidingId} />
          </div>
        </section>
      )}

      <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
        <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
        Commission is worked out on each bill at the rate set at that time. Voided bills don’t
        count. Salary is for the days someone was on your team that month.
      </p>

      <PayDialog
        key={paying?.staffId ?? 'closed'}
        row={paying}
        month={month}
        onClose={() => setPaying(null)}
        onDone={() => {
          setPaying(null);
          router.refresh();
        }}
      />
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-4',
        highlight ? 'border-primary bg-primary-soft' : 'border-border bg-card'
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}

const KINDS: { value: PayoutKind; label: string; text: string }[] = [
  { value: 'PAYMENT', label: 'Payment', text: 'Salary or commission paid' },
  { value: 'ADVANCE', label: 'Advance', text: 'Money given ahead of payday' },
];

function PayDialog({
  row,
  month,
  onClose,
  onDone,
}: {
  row: PayrollRow | null;
  month: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const due = row && row.balance > 0 ? row.balance : 0;
  const [kind, setKind] = useState<PayoutKind>(due > 0 ? 'PAYMENT' : 'ADVANCE');
  const [amount, setAmount] = useState(due > 0 ? String(due) : '');
  const [mode, setMode] = useState<PayoutMode>('CASH');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!row) return null;

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const res = await recordPayoutAction({
        staffId: row.staffId,
        month,
        kind,
        amount: amount === '' ? NaN : Number(amount),
        mode,
        note: note.trim() || undefined,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? null);
      }
      onDone();
    });

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Pay ${row.name}`}
      description={`Counts against ${monthLabel(month)}. ${
        row.balance > 0
          ? `${inr(row.balance)} is due.`
          : row.balance < 0
            ? `Already paid ${inr(-row.balance)} ahead.`
            : 'Nothing is due right now.'
      }`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending
              ? 'Saving…'
              : `Save ${amount ? inr(Number(amount)) : ''} ${kind === 'ADVANCE' ? 'advance' : 'payment'}`}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => setKind(k.value)}
              className={cn(
                'rounded-2xl border p-3 text-left transition-colors',
                kind === k.value
                  ? 'border-primary bg-primary-soft'
                  : 'border-border hover:border-primary'
              )}
            >
              <span className="block text-sm font-bold text-foreground">{k.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{k.text}</span>
            </button>
          ))}
        </div>
        <Input
          label="Amount (₹)"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
          error={errors.amount}
          autoFocus
        />
        <div>
          <p className="text-sm font-semibold text-foreground">Paid by</p>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Paid by">
            {PAYOUT_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={mode === m.value}
                onClick={() => setMode(m.value)}
                className={cn(
                  'flex-1 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                  mode === m.value
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-foreground hover:border-primary'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <Input
          label="Note (optional)"
          placeholder="e.g. Diwali advance"
          value={note}
          maxLength={120}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
