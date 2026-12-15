import Card from '@/components/ui/Card';
import MonthSwitcher from '@/components/pay/MonthSwitcher';
import PayBreakdown, { PaySummary } from '@/components/pay/PayBreakdown';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';
import { getStaffPay } from '@/server/pay';
import { parseMonth } from '@/lib/pay';

export const metadata = { title: 'My pay' };

/** A stylist's or receptionist's own month: what they earned, what was paid, what's left. */
export default async function MyPayPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { user, membership, memberships, frontDesk } = await requireStaff('/staff/pay');
  const month = parseMonth((await searchParams).month);
  const detail = await getStaffPay(membership.salonId, user.id, month);

  return (
    <StaffShell
      frontDesk={frontDesk}
      salonName={membership.salonName}
      who="My pay"
      canSwitch={memberships.length > 1}
    >
      <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">
        {membership.salonName}
      </p>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold text-foreground">My pay</h1>
        <MonthSwitcher month={month} basePath="/staff/pay" />
      </div>
      {detail ? (
        <div className="space-y-6">
          <Card>
            <PaySummary row={detail.row} />
          </Card>
          <PayBreakdown detail={detail} />
          <p className="text-sm text-muted-foreground">
            Something looks wrong? Talk to the owner — only they can record or change payments.
          </p>
        </div>
      ) : (
        <Card>
          <p className="text-sm text-muted-foreground">You weren’t on the team this month.</p>
        </Card>
      )}
    </StaffShell>
  );
}
