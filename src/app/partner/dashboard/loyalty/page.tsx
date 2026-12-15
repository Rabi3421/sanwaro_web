import { requireMembership } from '@/server/auth/roles';
import { loyaltyOverview } from '@/server/loyalty';
import LoyaltyManager from './LoyaltyManager';

export const metadata = { title: 'Loyalty points' };

export default async function LoyaltyPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/loyalty');
  const data = await loyaltyOverview(membership.salonId);
  return <LoyaltyManager {...data} readOnly={!!membership.viewOnly} />;
}
