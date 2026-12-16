import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import TrialCard from '@/components/plan/TrialCard';
import { requireMembership } from '@/server/auth/roles';
import { getSalonPlan, subscriptionHistory } from '@/server/subscription';
import { FEATURES, GRACE_DAYS, PLANS, TRIAL_DAYS, type PlanKey } from '@/lib/plans';
import { cn } from '@/lib/cn';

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
  const [s, history] = await Promise.all([
    getSalonPlan(membership.salonId),
    subscriptionHistory(membership.salonId),
  ]);
  const current: PlanKey | null = s.paidPlan;
  const rows = FEATURES.filter((f) => !f.decide);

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

      <h2 className="mt-10 font-display text-2xl font-semibold text-foreground">
        Choose your plan
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Online payment is coming soon. Until then{' '}
        {s.state === 'TRIAL'
          ? 'your trial includes every Pro feature.'
          : 'Sanwaro will contact you.'}
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {(['BASIC', 'PRO'] as PlanKey[]).map((k) => {
          const p = PLANS[k];
          const mine = current === k;
          const saving = p.monthly * 12 - p.yearly;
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
                ) : k === 'PRO' && s.state === 'TRIAL' ? (
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-dark">
                    On trial now
                  </span>
                ) : null}
              </div>
              <p>
                <span className="font-display text-4xl font-semibold text-foreground">
                  ₹{p.monthly}
                </span>
                <span className="text-muted-foreground"> / month</span>
                <span className="block text-sm text-muted-foreground">
                  or ₹{p.yearly.toLocaleString('en-IN')} a year (save ₹{saving}) · about ₹
                  {(p.monthly / 30).toFixed(2)} a day
                </span>
              </p>
              <ul className="space-y-1.5 text-sm text-foreground">
                <li className="flex gap-2">
                  <Icon
                    name="CheckIcon"
                    size={16}
                    className="mt-0.5 shrink-0 text-success-foreground"
                  />
                  Bookings, walk-ins, queue, calendar and billing
                </li>
                <li className="flex gap-2">
                  <Icon
                    name="CheckIcon"
                    size={16}
                    className="mt-0.5 shrink-0 text-success-foreground"
                  />
                  {k === 'BASIC'
                    ? `Up to ${p.maxStaff} service staff: barbers, stylists, beauticians`
                    : `Up to ${p.maxStaff} staff of every kind, including front desk and managers`}
                </li>
                <li className="flex gap-2">
                  <Icon
                    name="CheckIcon"
                    size={16}
                    className="mt-0.5 shrink-0 text-success-foreground"
                  />
                  {p.historyDays
                    ? `Reports and history for the last ${p.historyDays} days`
                    : 'Reports and history for your whole time on Sanwaro'}
                </li>
              </ul>
              <button
                type="button"
                disabled
                className="mt-auto h-11 rounded-full border border-border text-sm font-bold text-muted-foreground"
                title="Online payment is coming soon"
              >
                {mine ? 'Current plan' : `Choose ${p.name} · coming soon`}
              </button>
            </Card>
          );
        })}
      </div>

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
    </>
  );
}
