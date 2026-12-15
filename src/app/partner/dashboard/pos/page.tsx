import Icon from '@/components/ui/AppIcon';
import { requireMembership } from '@/server/auth/roles';
import { getPosData } from '@/server/pos';
import PosTerminal from './PosTerminal';

export const metadata = { title: 'POS' };

export default async function PosPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/pos');
  const data = await getPosData(membership.salonId);
  return (
    <>
      <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon name="ShoppingBagIcon" size={22} />
        </span>
        Point of sale
      </h1>
      <PosTerminal data={data} readOnly={!!membership.viewOnly} />
    </>
  );
}
