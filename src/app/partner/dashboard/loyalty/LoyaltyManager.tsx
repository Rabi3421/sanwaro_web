'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import Toggle from '@/components/ui/Toggle';
import { Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { MOVE_LABEL, pointsEarned, type LoyaltyRules } from '@/lib/loyalty';
import type { PointsHolder, PointsMove } from '@/server/loyalty';
import { saveLoyaltyAction } from './actions';

const when = (d: Date | string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(d));
const day = (d: Date | string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(d));
const n = (v: number) => v.toLocaleString('en-IN');
const digits = (v: string, max = 6) => v.replace(/\D/g, '').slice(0, max);

export default function LoyaltyManager({
  rules,
  holders,
  totals,
  recent,
  readOnly,
}: {
  rules: LoyaltyRules;
  holders: PointsHolder[];
  totals: { earned30: number; used30: number; clients: number; outstanding: number };
  recent: PointsMove[];
  readOnly: boolean;
}) {
  const used = holders.length > 0 || recent.length > 0;
  return (
    <>
      <div className="max-w-2xl">
        <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Icon name="SparklesIcon" size={22} />
          </span>
          Loyalty points
        </h1>
        <p className="mt-1 text-muted-foreground">
          Clients earn points on every bill and use them on their next visit. 1 point = ₹1 off, so
          it’s easy to explain at the counter.
        </p>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr),400px]">
        <div className="min-w-0 space-y-6">
          {used && (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {[
                {
                  label: 'Clients with points',
                  value: n(totals.clients),
                  note: 'points not lapsed',
                },
                {
                  label: 'Points outstanding',
                  value: n(totals.outstanding),
                  note: `${inr(totals.outstanding)} you owe in discounts`,
                },
                {
                  label: 'Earned (30 days)',
                  value: n(totals.earned30),
                  note: 'incl. welcome bonuses',
                },
                {
                  label: 'Used (30 days)',
                  value: n(totals.used30),
                  note: `${inr(totals.used30)} off bills`,
                },
              ].map((t) => (
                <div key={t.label} className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
                  <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-foreground">
                    {t.value}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
                </div>
              ))}
            </div>
          )}

          <Card padding="none" className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-bold text-foreground">Clients with points</h2>
              <p className="text-sm text-muted-foreground">
                Open a client to add or take away points by hand.
              </p>
            </div>
            {holders.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                {rules.enabled
                  ? 'Nobody has points yet. They are added when you bill a client with a mobile number.'
                  : 'Turn loyalty points on to start.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-5 py-3">Client</th>
                      <th className="px-3 py-3 text-right">Balance</th>
                      <th className="px-3 py-3 text-right">Earned</th>
                      <th className="px-3 py-3 text-right">Used</th>
                      <th className="px-5 py-3">Last activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {holders.map((h) => (
                      <tr key={h.customerId}>
                        <td className="px-5 py-3">
                          <Link
                            href={`/partner/dashboard/customers?id=${h.customerId}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {h.name}
                          </Link>
                          {h.phone && (
                            <p className="text-xs tabular-nums text-muted-foreground">{h.phone}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums text-primary-dark">
                          {n(h.balance)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                          {n(h.earned)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                          {n(h.used)}
                        </td>
                        <td className="px-5 py-3 text-muted-foreground">
                          {h.lastAt ? day(h.lastAt) : '—'}
                          {h.lastAt && rules.expiryMonths && (
                            <p className="text-xs">
                              lapses {day(addMonths(h.lastAt, rules.expiryMonths))}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {recent.length > 0 && (
            <Card padding="none" className="overflow-hidden">
              <h2 className="border-b border-border px-5 py-4 font-bold text-foreground">
                Recent activity
              </h2>
              <ul className="divide-y divide-border">
                {recent.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span
                      className={cn(
                        'w-16 flex-shrink-0 text-right font-bold tabular-nums',
                        m.points > 0 ? 'text-success-foreground' : 'text-danger-foreground'
                      )}
                    >
                      {m.points > 0 ? '+' : '−'}
                      {n(Math.abs(m.points))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/partner/dashboard/customers?id=${m.customerId}`}
                        className="font-semibold text-foreground hover:text-primary"
                      >
                        {m.customerName}
                      </Link>{' '}
                      <span className="text-muted-foreground">
                        · {MOVE_LABEL[m.kind]}
                        {m.billNo !== null && ` · bill #${m.billNo}`}
                        {m.note && m.kind === 'ADJUST' && ` · ${m.note}`}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-xs text-muted-foreground">
                      {when(m.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="xl:sticky xl:top-24 xl:self-start">
          <RulesForm rules={rules} readOnly={readOnly} />
        </aside>
      </div>
    </>
  );
}

function addMonths(d: Date | string, months: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + months);
  return x;
}

function RulesForm({ rules, readOnly }: { rules: LoyaltyRules; readOnly: boolean }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(rules.enabled);
  const [earn, setEarn] = useState(String(rules.earnPer100));
  const [min, setMin] = useState(String(rules.minRedeem));
  const [maxPct, setMaxPct] = useState(String(rules.maxRedeemPct));
  const [expiry, setExpiry] = useState(rules.expiryMonths ? String(rules.expiryMonths) : '');
  const [welcome, setWelcome] = useState(rules.welcomePoints ? String(rules.welcomePoints) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const earnN = Number(earn) || 0;
  const example = pointsEarned(1000, earnN);

  const submit = () =>
    start(async () => {
      setErrors({});
      setSaved(false);
      const res = await saveLoyaltyAction({
        enabled,
        earnPer100: earn === '' ? NaN : Number(earn),
        minRedeem: min === '' ? NaN : Number(min),
        maxRedeemPct: maxPct === '' ? NaN : Number(maxPct),
        expiryMonths: expiry === '' ? null : Number(expiry),
        welcomePoints: Number(welcome) || 0,
      });
      if (!res.ok) return setErrors(res.fieldErrors ?? {});
      setSaved(true);
      router.refresh();
    });

  return (
    <Card>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Toggle
          checked={enabled}
          onChange={setEnabled}
          label="Loyalty points"
          description="Clients with a mobile number earn on every bill."
          disabled={readOnly}
        />
        <Input
          label="Points per ₹100 billed"
          inputMode="numeric"
          value={earn}
          onChange={(e) => setEarn(digits(e.target.value, 2))}
          error={errors.earnPer100}
          hint={
            earnN > 0
              ? `A ₹1,000 bill earns ${n(example)} points (${earnN}% back).`
              : 'After discounts; tips don’t count.'
          }
          disabled={readOnly}
        />
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Use from (points)"
            inputMode="numeric"
            value={min}
            onChange={(e) => setMin(digits(e.target.value))}
            error={errors.minRedeem}
            hint="Fewest at a time"
            disabled={readOnly}
          />
          <Input
            label="Up to (% of bill)"
            inputMode="numeric"
            value={maxPct}
            onChange={(e) => setMaxPct(digits(e.target.value, 3))}
            error={errors.maxRedeemPct}
            hint="Most points can pay"
            disabled={readOnly}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Points lapse"
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
            error={errors.expiryMonths}
            disabled={readOnly}
          >
            <option value="">Never</option>
            {[3, 6, 12, 24].map((m) => (
              <option key={m} value={m}>
                {m} months without a visit
              </option>
            ))}
          </Select>
          <Input
            label="Welcome bonus"
            inputMode="numeric"
            placeholder="0"
            value={welcome}
            onChange={(e) => setWelcome(digits(e.target.value, 5))}
            error={errors.welcomePoints}
            hint="On a client’s first bill"
            disabled={readOnly}
          />
        </div>
        {!readOnly && (
          <div className="flex items-center justify-end gap-3">
            {saved && (
              <span className="flex items-center gap-1 text-sm font-semibold text-success-foreground">
                <Icon name="CheckCircleIcon" size={16} /> Saved
              </span>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Points come off at the POS like a discount, after any offer. Voiding a bill takes back the
          points it earned and returns the points it used.
        </p>
      </form>
    </Card>
  );
}
