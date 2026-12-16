import Link from 'next/link';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import TrialCard from '@/components/plan/TrialCard';
import { requireMembership } from '@/server/auth/roles';
import { getSalonPlan, subscriptionHistory } from '@/server/subscription';
import { paymentsEnabled, paymentsLive, planPayments } from '@/server/plan-payments';
import {
  FEATURES,
  GRACE_DAYS,
  PLANS,
  TRIAL_DAYS,
  nextTerm,
  upgradeQuote,
  type BillingCycle,
  type PlanKey,
  type TermQuote,
} from '@/lib/plans';
import PlanChooser from './PlanChooser';

export const metadata = { title: 'Plan & billing' };

const day = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const EVENT: Record<string, string> = {
  TRIAL_STARTED: 'Free trial started',
  TRIAL_EXTENDED: 'Trial extended',
  PLAN_STARTED: 'Plan started',
  RENEWED: 'Renewed',
  UPGRADED: 'Upgraded',
  DOWNGRADE_SCHEDULED: 'Downgrade scheduled',
  DOWNGRADED: 'Downgraded',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  OVERRIDE: 'Changed by Sanwaro',
};

const cell = (v: string | boolean) =>
  v === true ? (
    <Icon
      name="CheckIcon"
      size={18}
      className="mx-auto text-success-foreground"
      aria-label="Included"
    />
  ) : v === false ? (
    <span className="text-muted-foreground" aria-label="Not included">
      —
    </span>
  ) : (
    <span className="font-semibold text-foreground">{v}</span>
  );

export default async function PlanPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/plan');
  const [s, history, payments] = await Promise.all([
    getSalonPlan(membership.salonId),
    subscriptionHistory(membership.salonId),
    planPayments(membership.salonId),
  ]);
  const current: PlanKey | null = s.paidPlan;
  const rows = FEATURES;
  const now = Date.now();
  const quote = (k: PlanKey) =>
    Object.fromEntries(
      (['MONTHLY', 'YEARLY'] as BillingCycle[]).map((c) => [c, nextTerm(s.row, k, c, now)])
    ) as Record<BillingCycle, TermQuote>;
  const quotes = { BASIC: quote('BASIC'), PRO: quote('PRO') };

  return (
    <>
      <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon name="CreditCardIcon" size={22} />
        </span>
        Plan &amp; billing
      </h1>
      <p className="mt-1.5 text-muted-foreground">
        {membership.salonName}. One plan per salon; your customers never pay for Sanwaro.
      </p>

      <div className="mt-6">
        <TrialCard s={s} />
      </div>

      <PlanChooser
        quotes={quotes}
        current={s.state === 'EXPIRED' ? null : current}
        state={s.state}
        trialEndsAt={s.trialEndsAt}
        enabled={paymentsEnabled()}
        live={paymentsLive()}
        salonName={membership.salonName}
        upgrade={upgradeQuote(s.row, now)}
        nextPlan={s.nextPlan}
      />

      <Card className="mt-8" padding="none">
        <div className="px-5 py-4">
          <CardHeader title="What each plan includes" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-y border-border bg-muted text-left">
                <th className="px-5 py-2.5 font-semibold">Feature</th>
                <th className="px-3 py-2.5 text-center font-semibold">Free trial</th>
                <th className="px-3 py-2.5 text-center font-semibold">
                  Basic ₹{PLANS.BASIC.monthly}
                </th>
                <th className="px-3 py-2.5 text-center font-semibold">Pro ₹{PLANS.PRO.monthly}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((f) => (
                <tr key={f.label}>
                  <td className="px-5 py-2.5 text-foreground">{f.label}</td>
                  <td className="px-3 py-2.5 text-center">{cell(f.pro)}</td>
                  <td className="px-3 py-2.5 text-center">{cell(f.basic)}</td>
                  <td className="px-3 py-2.5 text-center">{cell(f.pro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="When the free trial ends" />
          <ol className="mt-3 space-y-3 text-sm">
            {[
              [`Day ${TRIAL_DAYS}`, 'The trial ends. Choose Basic or Pro.'],
              [`${GRACE_DAYS} more days`, 'Everything keeps working while you pay.'],
              [
                'After that',
                'New online bookings and walk-ins pause until you choose a plan. Existing bookings, bills, clients and reports stay safe, and your customers aren’t told why.',
              ],
              ['When you pay', 'Everything switches back on at once.'],
            ].map(([k, v], i) => (
              <li key={k} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-dark">
                  {i + 1}
                </span>
                <span>
                  <b className="text-foreground">{k}.</b>{' '}
                  <span className="text-muted-foreground">{v}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <CardHeader title="History" />
          {history.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border text-sm">
              {history.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-semibold text-foreground">{EVENT[e.kind] ?? e.kind}</span>
                    {e.plan && (
                      <span className="text-muted-foreground"> · {PLANS[e.plan].name}</span>
                    )}
                    {e.amount !== null && (
                      <span className="text-muted-foreground"> · ₹{e.amount}</span>
                    )}
                    {e.note && (
                      <span className="block text-xs text-muted-foreground">{e.note}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{day(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card className="mt-8" padding="none">
        <div className="px-5 py-4">
          <CardHeader title="Payments" />
        </div>
        {payments.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            No payments yet. Receipts for your plan show up here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-y border-border bg-muted text-left">
                  <th className="px-5 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Plan</th>
                  <th className="px-3 py-2.5 font-semibold">Covers</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-2.5 text-foreground">{day(p.paidAt)}</td>
                    <td className="px-3 py-2.5 text-foreground">
                      {p.kind === 'UPGRADE'
                        ? 'Upgrade to Pro'
                        : `${PLANS[p.plan].name} · ${p.cycle === 'YEARLY' ? 'yearly' : 'monthly'}`}
                      {!p.live && (
                        <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning-foreground">
                          Test
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {p.periodStart && p.periodEnd
                        ? `${day(p.periodStart)} – ${day(p.periodEnd)}`
                        : 'Being checked by Sanwaro'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-foreground">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      {p.status === 'PAID' ? (
                        <Link
                          href={`/partner/plan-receipt/${p.id}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {p.receiptNo}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
