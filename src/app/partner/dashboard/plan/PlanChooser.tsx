'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/AppIcon';
import {
  PLANS,
  type BillingCycle,
  type PlanKey,
  type SubState,
  type TermQuote,
  type UpgradeQuote,
} from '@/lib/plans';
import { cn } from '@/lib/cn';
import { confirmCheckoutAction, startCheckoutAction } from './actions';

type Quotes = Record<PlanKey, Record<BillingCycle, TermQuote>>;

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', cb: (r: { error?: { description?: string } }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error('load'));
    };
    document.body.appendChild(s);
  });
  return loading;
}

const day = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const Tick = ({ children }: { children: React.ReactNode }) => (
  <li className="flex gap-2">
    <Icon name="CheckIcon" size={16} className="mt-0.5 shrink-0 text-success-foreground" />
    {children}
  </li>
);

export default function PlanChooser({
  quotes,
  current,
  state,
  trialEndsAt,
  enabled,
  live,
  salonName,
  upgrade,
  nextPlan,
}: {
  upgrade: UpgradeQuote;
  nextPlan: { plan: PlanKey; from: string } | null;
  quotes: Quotes;
  current: PlanKey | null;
  state: SubState;
  trialEndsAt: string;
  enabled: boolean;
  live: boolean;
  salonName: string;
}) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>('MONTHLY');
  const [busy, setBusy] = useState<PlanKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function pay(plan: PlanKey, isUpgrade = false) {
    setError(null);
    setDone(null);
    setBusy(plan);
    const start = await startCheckoutAction(plan, cycle, isUpgrade);
    if (!start.ok) {
      setBusy(null);
      setError(start.error);
      return;
    }
    try {
      await loadCheckout();
    } catch {
      setBusy(null);
      setError('Couldn’t open Razorpay. Check your internet and try again.');
      return;
    }
    const rzp = new window.Razorpay!({
      key: start.keyId,
      order_id: start.orderId,
      amount: start.amount,
      currency: 'INR',
      name: 'Sanwaro',
      description: `${start.description} · ${salonName}`,
      prefill: start.prefill,
      theme: { color: '#B56F4A' },
      modal: { ondismiss: () => setBusy(null) },
      handler: async (r: RazorpayResponse) => {
        const res = await confirmCheckoutAction({
          orderId: r.razorpay_order_id,
          paymentId: r.razorpay_payment_id,
          signature: r.razorpay_signature,
        });
        setBusy(null);
        if (!res.ok) setError(res.error);
        else if (res.status === 'NEEDS_REVIEW')
          setDone(
            'We received your payment but need to check it before your plan changes. Sanwaro will sort it out within a day; nothing to do on your side.'
          );
        else
          setDone(
            `Payment received. ${isUpgrade ? 'You’re on Pro now, paid' : `${PLANS[res.plan].name} is paid`} until ${res.periodEnd ? day(res.periodEnd) : ''}. Your receipt is under Payments, and we’ve emailed it to you.`
          );
        router.refresh();
      },
    });
    rzp.on('payment.failed', (r) =>
      setError(
        `Payment didn’t go through${r.error?.description ? `: ${r.error.description}` : ''}. No money was taken; you can try again.`
      )
    );
    rzp.open();
  }

  return (
    <>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-foreground">Choose your plan</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {!enabled
              ? `Online payment isn’t switched on yet. ${state === 'TRIAL' ? 'Your trial includes every Pro feature.' : 'Sanwaro will contact you.'}`
              : state === 'TRIAL'
                ? `Pay any time: your plan starts when the trial ends on ${day(trialEndsAt)}, so you keep every free day.`
                : 'Pay by UPI, card or net banking. Your plan switches on as soon as the payment goes through.'}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Billing period"
          className="inline-flex rounded-full border border-border bg-card p-1 text-sm font-semibold"
        >
          {(['MONTHLY', 'YEARLY'] as BillingCycle[]).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cycle === c}
              onClick={() => setCycle(c)}
              className={cn(
                'rounded-full px-4 py-1.5 transition-colors',
                cycle === c
                  ? 'bg-primary text-white'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {c === 'MONTHLY' ? 'Monthly' : 'Yearly · 2 months free'}
            </button>
          ))}
        </div>
      </div>

      {enabled && !live && (
        <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
          <b>Test mode.</b> Payments use Razorpay’s test keys: no real money moves. Use Razorpay’s
          test card or test UPI ID (success@razorpay).
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-foreground"
        >
          {error}
        </p>
      )}
      {done && (
        <p
          role="status"
          className="mt-4 flex gap-2 rounded-xl bg-success-soft px-4 py-3 text-sm font-semibold text-success-foreground"
        >
          <Icon name="CheckCircleIcon" size={18} className="shrink-0" />
          {done}
        </p>
      )}

      {nextPlan && (
        <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-foreground">
          {PLANS[nextPlan.plan].name} is paid for and starts on <b>{day(nextPlan.from)}</b>, when
          your current term ends.
        </p>
      )}
      {enabled && upgrade.ok && (
        <Card className="mt-4 flex flex-wrap items-center justify-between gap-4 border-primary">
          <div>
            <p className="font-display text-xl font-semibold text-foreground">Upgrade to Pro now</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pay the difference for the {upgrade.days} days of Basic you’ve already paid for, and
              they become Pro days, still paid until {day(upgrade.until)}.
            </p>
          </div>
          <Button disabled={busy !== null} onClick={() => pay('PRO', true)}>
            {busy === 'PRO'
              ? 'Opening payment…'
              : `Upgrade · ₹${upgrade.amount.toLocaleString('en-IN')}`}
          </Button>
        </Card>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {(['BASIC', 'PRO'] as PlanKey[]).map((k) => {
          const p = PLANS[k];
          const q = quotes[k][cycle];
          const mine = current === k;
          const renew = mine && state !== 'EXPIRED';
          return (
            <Card
              key={k}
              className={cn(
                'flex flex-col gap-4',
                k === 'PRO' && 'border-primary',
                mine && 'ring-2 ring-primary'
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-2xl font-semibold text-foreground">{p.name}</p>
                  <p className="text-sm text-muted-foreground">{p.tagline}</p>
                </div>
                {mine ? (
                  <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-bold text-success-foreground">
                    Your plan
                  </span>
                ) : k === 'PRO' && state === 'TRIAL' ? (
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-dark">
                    On trial now
                  </span>
                ) : null}
              </div>
              <p>
                {cycle === 'MONTHLY' ? (
                  <>
                    <span className="font-display text-4xl font-semibold text-foreground">
                      ₹{p.monthly}
                    </span>
                    <span className="text-muted-foreground"> / month</span>
                    <span className="block text-sm text-muted-foreground">
                      about ₹{(p.monthly / 30).toFixed(2)} a day
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-display text-4xl font-semibold text-foreground">
                      ₹{p.yearly.toLocaleString('en-IN')}
                    </span>
                    <span className="text-muted-foreground"> / year</span>
                    <span className="block text-sm text-muted-foreground">
                      save ₹{p.monthly * 12 - p.yearly} against paying monthly
                    </span>
                  </>
                )}
              </p>
              <ul className="space-y-1.5 text-sm text-foreground">
                <Tick>Bookings, walk-ins, queue, calendar and billing</Tick>
                <Tick>
                  {k === 'BASIC'
                    ? `Up to ${p.maxStaff} service staff: barbers, stylists, beauticians`
                    : `Up to ${p.maxStaff} staff of every kind, including front desk and managers`}
                </Tick>
                <Tick>
                  {p.historyDays
                    ? `Reports and history for the last ${p.historyDays} days`
                    : 'Reports and history for your whole time on Sanwaro'}
                </Tick>
                {k === 'PRO' && (
                  <Tick>Packages, memberships, offers, loyalty and WhatsApp marketing</Tick>
                )}
              </ul>
              <div className="mt-auto space-y-2">
                {enabled && q.ok && (
                  <p className="text-xs text-muted-foreground">
                    {q.kind === 'DOWNGRADE_SCHEDULED'
                      ? `Pro carries on until ${day(q.start)}, then Basic until ${day(q.end)}. Above ${p.maxStaff} staff or front desk accounts are paused then; you choose who stays.`
                      : state === 'TRIAL' && !current
                        ? `Starts ${day(q.start)} when your trial ends · paid until ${day(q.end)}`
                        : `Paid until ${day(q.end)}`}
                  </p>
                )}
                {enabled && !q.ok && <p className="text-xs text-muted-foreground">{q.reason}</p>}
                <Button
                  fullWidth
                  variant={k === 'PRO' ? 'primary' : 'secondary'}
                  disabled={!enabled || !q.ok || busy !== null}
                  onClick={() => pay(k)}
                >
                  {!enabled
                    ? mine
                      ? 'Current plan'
                      : `Choose ${p.name} · coming soon`
                    : busy === k
                      ? 'Opening payment…'
                      : q.ok && q.kind === 'DOWNGRADE_SCHEDULED'
                        ? `Switch to Basic from ${day(q.start)} · ₹${q.amount.toLocaleString('en-IN')}`
                        : `${renew ? 'Renew' : 'Choose'} ${p.name} · ₹${(q.ok ? q.amount : 0).toLocaleString('en-IN')}`}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
