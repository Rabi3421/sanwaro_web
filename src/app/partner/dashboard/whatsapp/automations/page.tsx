import { requireMembership } from '@/server/auth/roles';
import { waStatus } from '@/server/whatsapp';
import { getAutomations } from '@/server/wa';
import { getEntitlements } from '@/server/entitlements';
import WaHeader from '../WaHeader';
import AutomationsList from './AutomationsList';

export const metadata = { title: 'Automatic WhatsApp messages' };

export default async function AutomationsPage() {
  const { membership } = await requireMembership(
    ['OWNER'],
    '/partner/dashboard/whatsapp/automations'
  );
  const [autos, ent] = await Promise.all([
    getAutomations(membership.salonId),
    getEntitlements(membership.salonId),
  ]);
  return (
    <>
      <WaHeader
        salonId={membership.salonId}
        active="/partner/dashboard/whatsapp/automations"
        live={waStatus().live}
        text="Sanwaro sends these for you on WhatsApp. Each one goes to a client once, and never to clients who opted out."
      />
      <AutomationsList
        items={autos}
        salonName={membership.salonName}
        readOnly={!!membership.viewOnly}
        pro={ent.pro}
      />
    </>
  );
}
