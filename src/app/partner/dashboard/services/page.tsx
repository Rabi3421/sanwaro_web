import { requireMembership } from '@/server/auth/roles';
import { listMenu } from '@/server/menu';
import ServiceMenu from './ServiceMenu';

export const metadata = { title: 'Services' };

export default async function ServicesPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/services');
  const services = await listMenu(membership.salonId);
  return <ServiceMenu services={services} />;
}
