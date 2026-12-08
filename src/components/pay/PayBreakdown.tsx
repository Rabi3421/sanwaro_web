'use client';

import React from 'react';
import Badge from '@/components/ui/Badge';
import Card, { CardHeader } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { inr, payLabel } from '@/lib/pay';
import type { PayrollRow, StaffPayDetail } from '@/server/pay';

const MODE = { CASH: 'Cash', UPI: 'UPI', BANK: 'Bank' } as const;

export const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));

/** "₹2,400 due" / "Settled" / "₹500 paid ahead". */
export function BalanceBadge({ balance }: { balance: number }) {
  if (balance === 0) return <Badge tone="success">Settled</Badge>;
  if (balance < 0) return <Badge tone="gold">{inr(-balance)} paid ahead</Badge>;
  return <Badge tone="warning">{inr(balance)} due</Badge>;
}

/** Earned vs paid for one person's month. Shared by the owner's detail view and "My pay". */
export function PaySummary({ row }: { row: PayrollRow }) {
  const prorated = row.salary > 0 && row.salaryDays < row.totalDays;
  const lines: { label: string; value: string; note?: string; strong?: boolean }[] = [];
  if (row.payType !== 'SALARY' || row.commission > 0)
    lines.push({
      label: 'Commission',
      value: inr(row.commission),
      note: `${row.services} service${row.services === 1 ? '' : 's'} · ${inr(row.sales)} billed`,
    });
  if (row.salary > 0 || row.payType !== 'COMMISSION')
    lines.push({
      label: 'Salary',
      value: inr(row.salary),
      note: prorated ? `${row.salaryDays} of ${row.totalDays} days` : undefined,
    });
  lines.push({ label: 'Earned', value: inr(row.salary + row.commission), strong: true });
  if (row.advances > 0) lines.push({ label: 'Advances', value: `−${inr(row.advances)}` });
  if (row.payments > 0) lines.push({ label: 'Paid', value: `−${inr(row.payments)}` });

  return (
    <div>
      <dl className="space-y-2 text-sm">
        {lines.map((l) => (
          <div
            key={l.label}
            className={cn(
              'flex items-baseline justify-between gap-4',
              l.strong && 'border-t border-border pt-2'
            )}
          >
            <dt className={l.strong ? 'font-bold text-foreground' : 'text-muted-foreground'}>
              {l.label}
              {l.note && <span className="ml-2 text-xs text-muted-foreground">{l.note}</span>}
            </dt>
            <dd className={cn('tabular-nums', l.strong ? 'font-bold' : 'font-semibold')}>
              {l.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-muted px-4 py-3">
        <span className="text-sm font-bold text-foreground">
          {row.balance >= 0 ? 'Balance due' : 'Paid ahead'}
        </span>
        <span className="font-display text-2xl font-semibold tabular-nums text-foreground">
          {inr(Math.abs(row.balance))}
        </span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Pay: {payLabel(row)}</p>
    </div>
  );
}

/** Days worked and every payment made, for one person's month. */
export default function PayBreakdown({
  detail,
  onVoid,
  voidingId,
}: {
  detail: StaffPayDetail;
  onVoid?: (id: string) => void;
  voidingId?: string | null;
}) {
  const { days, payouts } = detail;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Payments & advances" />
        {payouts.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nothing paid for this month yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {payouts.map((p) => (
              <li
                key={p.id}
                className={cn(
                  'flex items-center justify-between gap-3 py-3 text-sm',
                  p.voided && 'opacity-60'
                )}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    <span className={p.voided ? 'line-through' : undefined}>{inr(p.amount)}</span>{' '}
                    <span className="font-normal text-muted-foreground">
                      {p.kind === 'ADVANCE' ? 'advance' : 'payment'} · {MODE[p.mode]}
                    </span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dayLabel(p.paidOn)}
                    {p.note && <> · {p.note}</>}
                    {p.voided && <> · cancelled</>}
                  </p>
                </div>
                {onVoid && !p.voided && (
                  <button
                    type="button"
                    onClick={() => onVoid(p.id)}
                    disabled={voidingId === p.id}
                    className="flex-shrink-0 text-xs font-semibold text-muted-foreground hover:text-danger-foreground disabled:opacity-50"
                  >
                    {voidingId === p.id ? 'Cancelling…' : 'Cancel entry'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Day by day" description="Paid bills for customers they served." />
        {days.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No billed services this month.</p>
        ) : (
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="pb-2 font-semibold">Day</th>
                <th className="pb-2 text-right font-semibold">Services</th>
                <th className="pb-2 text-right font-semibold">Billed</th>
                <th className="pb-2 text-right font-semibold">Commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {days.map((d) => (
                <tr key={d.date}>
                  <td className="py-2 text-foreground">{dayLabel(d.date)}</td>
                  <td className="py-2 text-right tabular-nums">{d.services}</td>
                  <td className="py-2 text-right tabular-nums">{inr(d.sales)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {inr(d.commission)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
