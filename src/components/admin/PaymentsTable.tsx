import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import PlanAdminButton from './PlanAdminButton';
import { PLANS } from '@/lib/plans';
import type { HeldPayment } from '@/server/admin-plans';

const when = (d: Date) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const STATUS: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  PAID: { label: 'Paid', tone: 'success' },
  NEEDS_REVIEW: { label: 'Needs review', tone: 'warning' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

/** Plan payments for the super admin, with refund / apply buttons where they make sense. */
export default function PaymentsTable({
  rows,
  showSalon = true,
  actions = true,
}: {
  rows: HeldPayment[];
  showSalon?: boolean;
  actions?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-y border-border bg-muted text-left">
            <th className="px-5 py-2.5 font-semibold">Date</th>
            {showSalon && <th className="px-3 py-2.5 font-semibold">Salon</th>}
            <th className="px-3 py-2.5 font-semibold">What</th>
            <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
            <th className="px-3 py-2.5 font-semibold">Status</th>
            {actions && <th className="px-5 py-2.5 text-right font-semibold">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((p) => {
            const st = STATUS[p.status] ?? { label: p.status, tone: 'neutral' as const };
            const left = p.amount - p.refunded;
            return (
              <tr key={p.id} className="align-top">
                <td className="px-5 py-2.5 text-foreground">{when(p.at)}</td>
                {showSalon && (
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/admin/salons/${p.salonId}`}
                      className="font-semibold text-foreground hover:text-primary"
                    >
                      {p.salonName}
                    </Link>
                  </td>
                )}
                <td className="px-3 py-2.5 text-foreground">
                  {p.kind === 'UPGRADE'
                    ? 'Upgrade to Pro'
                    : `${PLANS[p.plan].name} · ${p.cycle === 'YEARLY' ? 'yearly' : 'monthly'}`}
                  {!p.live && (
                    <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning-foreground">
                      Test
                    </span>
                  )}
                  <span className="block text-xs text-muted-foreground">
                    {[p.receiptNo, p.paymentId].filter(Boolean).join(' · ')}
                  </span>
                  {p.reason && (
                    <span className="block text-xs text-muted-foreground">{p.reason}</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-foreground">
                  ₹{p.amount.toLocaleString('en-IN')}
                  {p.refunded > 0 && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      ₹{p.refunded.toLocaleString('en-IN')} refunded
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <Badge tone={st.tone}>{st.label}</Badge>
                </td>
                {actions && (
                  <td className="px-5 py-2.5">
                    <div className="flex flex-wrap justify-end gap-2">
                      {p.status === 'NEEDS_REVIEW' && (
                        <PlanAdminButton kind="approve" target={p.id} size="sm" />
                      )}
                      {(p.status === 'PAID' || p.status === 'NEEDS_REVIEW') && left > 0 && (
                        <PlanAdminButton kind="refund" target={p.id} maxRefund={left} size="sm" />
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
