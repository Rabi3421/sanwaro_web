import { requireMembership } from '@/server/auth/roles';
import { listMenu } from '@/server/menu';
import ServiceCatalog from './ServiceCatalog';

export const metadata = { title: 'Services' };

export default async function ServicesPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/services');
  const menu = await listMenu(membership.salonId);
  return <ServiceCatalog menu={menu} readOnly={!!membership.viewOnly} />;
}
