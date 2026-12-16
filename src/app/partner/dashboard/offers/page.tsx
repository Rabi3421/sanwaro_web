import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { listOffers } from '@/server/offers';
import { planServices } from '@/server/packages';
import OffersManager from './OffersManager';

export const metadata = { title: 'Offers' };

export default async function OffersPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/offers');
  if (!(await getEntitlements(membership.salonId)).pro) return <ProLock feature={'offers'} />;
  const [offers, services] = await Promise.all([
    listOffers(membership.salonId),
    planServices(membership.salonId),
  ]);
  return (
    <OffersManager
      offers={offers}
      services={services}
      salonName={membership.salonName}
      readOnly={!!membership.viewOnly}
    />
  );
}
