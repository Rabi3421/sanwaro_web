import { redirect } from 'next/navigation';
import PosTerminal from '@/app/partner/dashboard/pos/PosTerminal';
import { getPosData } from '@/server/pos';
import { sql } from '@/server/db';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';

export const metadata = { title: 'Billing' };

/** The front desk's till: walk-ins, settling booked visits, counter sales, plans. */
export default async function DeskBillingPage() {
  const { membership, memberships, frontDesk } = await requireStaff('/staff/billing');
  if (!frontDesk) redirect('/staff');
  const [data, [rules]] = await Promise.all([
    getPosData(membership.salonId),
    sql<
      { allowed: boolean }[]
    >`select team_can_discount as allowed from salons where id = ${membership.salonId}`,
  ]);
  return (
    <StaffShell
      frontDesk
      wide
      salonName={membership.salonName}
      who="Front desk"
      canSwitch={memberships.length > 1}
    >
      <h1 className="font-display text-3xl font-semibold text-foreground">Billing</h1>
      {!rules?.allowed && (
        <p className="mt-1 text-sm text-muted-foreground">
          Bills use menu prices. Offers, promo codes, packages and points apply as usual; only the
          owner can change a price or give a discount.
        </p>
      )}
      <PosTerminal data={data} readOnly={false} lockPrices={!rules?.allowed} ownerLinks={false} />
    </StaffShell>
  );
}
