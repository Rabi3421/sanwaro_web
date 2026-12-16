import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireMembership } from '@/server/auth/roles';
import { planReceipt } from '@/server/plan-payments';
import { PLANS } from '@/lib/plans';
import PrintButton from './PrintButton';

export const metadata = { title: 'Payment receipt' };
export const dynamic = 'force-dynamic';

const day = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const METHOD: Record<string, string> = {
  upi: 'UPI',
  card: 'Card',
  netbanking: 'Net banking',
  wallet: 'Wallet',
  emi: 'EMI',
};

/** Receipt for a plan payment, for the salon owner to print or save. */
export default async function PlanReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { membership } = await requireMembership(['OWNER'], `/partner/plan-receipt/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await planReceipt(membership.salonId, id);
  if (!r) notFound();

  const rows: [string, string][] = [
    ['Receipt no.', r.receiptNo!],
    ['Paid on', day(r.paidAt)],
    ['Salon', r.salonName],
    ...(r.address ? ([['Address', r.address]] as [string, string][]) : []),
    [
      'Plan',
      r.kind === 'UPGRADE'
        ? 'Upgrade from Basic to Pro'
        : `Sanwaro ${PLANS[r.plan].name} · ${r.cycle === 'YEARLY' ? 'yearly' : 'monthly'}`,
    ],
    ['Covers', `${day(r.periodStart!)} – ${day(r.periodEnd!)}`],
    ['Paid by', r.method ? (METHOD[r.method] ?? r.method) : 'Online'],
    ['Razorpay payment ID', r.paymentId ?? '—'],
  ];

  return (
    <main className="mx-auto max-w-xl px-5 py-10 print:py-0">
      <div className="mb-5 flex items-center justify-between gap-3 print:hidden">
        <Link
          href="/partner/dashboard/plan"
          className="text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          ← Plan &amp; billing
        </Link>
        <PrintButton />
      </div>
      <div className="rounded-3xl border border-border bg-card p-8 print:border-0">
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-border pb-6">
          <div>
            <p className="font-display text-3xl font-semibold text-primary">Sanwaro</p>
            <p className="mt-1 text-sm text-muted-foreground">Payment receipt</p>
          </div>
          <div className="text-right">
            <p className="font-display text-3xl font-semibold text-foreground">
              ₹{r.amount.toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-sm font-semibold text-success-foreground">Paid</p>
          </div>
        </div>
        {!r.live && (
          <p className="mt-5 rounded-xl bg-warning-soft px-4 py-2.5 text-sm font-semibold text-warning-foreground">
            Test payment: no real money was charged.
          </p>
        )}
        <dl className="mt-5 divide-y divide-border text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-6 py-2.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-right font-semibold text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-xs text-muted-foreground">
          Payment for the salon’s Sanwaro subscription, received through Razorpay. Keep this receipt
          for your records.
        </p>
      </div>
    </main>
  );
}
