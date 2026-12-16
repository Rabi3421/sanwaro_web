import Link from 'next/link';
import Card, { CardHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import PaymentsTable from '@/components/admin/PaymentsTable';
import { requirePlatformRole } from '@/server/auth/session';
import { planOverview } from '@/server/admin-plans';
import { formatPhone } from '@/server/phone';
import { paymentsEnabled, paymentsLive } from '@/server/plan-payments';

export const metadata = { title: 'Plans & payments' };
export const dynamic = 'force-dynamic';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const TONE = { TRIAL: 'primary', ACTIVE: 'success', GRACE: 'warning', EXPIRED: 'danger' } as const;

/** Super admin: how salons are doing on plans, money in, and what needs a hand. */
export default async function AdminPlansPage() {
  await requirePlatformRole(['SUPER_ADMIN'], '/admin/plans');
  const o = await planOverview();
  const conv = o.conversion.ended
    ? `${Math.round((o.conversion.paid / o.conversion.ended) * 100)}%`
    : '—';
  const tiles: [string, string, string?][] = [
    ['On free trial', String(o.counts.trial), `${o.counts.trialEnding} end within 7 days`],
    ['Paying · Basic', String(o.counts.basic)],
    ['Paying · Pro', String(o.counts.pro)],
    ['In grace', String(o.counts.grace), '3 days to pay'],
    ['Ended', String(o.counts.expired), 'new bookings paused'],
    ['Monthly plan value', inr(o.mrr), 'running paid plans; yearly ÷ 12'],
    ['Trial → paid', conv, `${o.conversion.paid} of ${o.conversion.ended} trials that ended`],
    [
      'Received · 30 days',
      inr(o.money.live30),
      `${inr(o.money.liveAll)} all time · ${inr(o.money.refunded)} refunded`,
    ],
  ];

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Plans &amp; payments</h1>
      <p className="mt-1 text-muted-foreground">
        Live salons only. Change a salon’s plan from its page.{' '}
        {!paymentsEnabled()
          ? 'Online payment isn’t switched on (no Razorpay keys).'
          : paymentsLive()
            ? 'Razorpay is live.'
            : `Razorpay is in test mode (${inr(o.money.test30)} in test payments in the last 30 days, not counted).`}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
              {value}
            </p>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </div>
        ))}
      </div>

      {o.review.length > 0 && (
        <Card className="mt-8 border-warning" padding="none">
          <div className="px-5 py-4">
            <CardHeader title={`Payments that need a look (${o.review.length})`} />
            <p className="mt-1 text-sm text-muted-foreground">
              Money arrived but the plan wasn’t changed. Apply the plan, or refund it in Razorpay
              and record the refund.
            </p>
          </div>
          <PaymentsTable rows={o.review} />
        </Card>
      )}

      <Card className="mt-8" padding="none">
        <div className="px-5 py-4">
          <CardHeader title="Salons to follow up" />
          <p className="mt-1 text-sm text-muted-foreground">
            Trials and plans ending within 7 days, in grace, or ended in the last 30 days. They also
            get reminder emails.
          </p>
        </div>
        {o.attention.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">Nobody right now.</p>
        ) : (
          <ul className="divide-y divide-border border-t border-border text-sm">
            {o.attention.map((a) => (
              <li
                key={a.salonId}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <span>
                  <Link
                    href={`/admin/salons/${a.salonId}`}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {a.name}
                  </Link>
                  <span className="text-muted-foreground"> · {a.city}</span>
                </span>
                <span className="flex items-center gap-3">
                  {a.ownerPhone && (
                    <a
                      href={`tel:${a.ownerPhone}`}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {formatPhone(a.ownerPhone)}
                    </a>
                  )}
                  <Badge tone={TONE[a.state as keyof typeof TONE] ?? 'neutral'}>{a.label}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {o.failed.length > 0 && (
        <Card className="mt-8" padding="none">
          <div className="px-5 py-4">
            <CardHeader title="Failed payments · 14 days" />
            <p className="mt-1 text-sm text-muted-foreground">
              No money was taken. Worth a call if the salon didn’t try again.
            </p>
          </div>
          <PaymentsTable rows={o.failed} actions={false} />
        </Card>
      )}

      <Card className="mt-8" padding="none">
        <div className="px-5 py-4">
          <CardHeader title="Recent payments" />
        </div>
        {o.recent.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <PaymentsTable rows={o.recent} />
        )}
      </Card>
    </>
  );
}
