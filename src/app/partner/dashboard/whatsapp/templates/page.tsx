import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { waStatus } from '@/server/whatsapp';
import { listTemplates } from '@/server/wa';
import WaHeader from '../WaHeader';
import TemplatesManager from './TemplatesManager';

export const metadata = { title: 'WhatsApp templates' };

export default async function TemplatesPage() {
  const { membership } = await requireMembership(
    ['OWNER'],
    '/partner/dashboard/whatsapp/templates'
  );
  if (!(await getEntitlements(membership.salonId)).pro) return <ProLock feature={'whatsapp'} />;
  const templates = await listTemplates(membership.salonId);
  const live = waStatus().live;
  return (
    <>
      <WaHeader
        salonId={membership.salonId}
        active="/partner/dashboard/whatsapp/templates"
        live={live}
        text="WhatsApp only lets businesses start a chat with a message Meta has approved. Write yours here and send it for review; it usually takes a few minutes to a day."
      />
      <TemplatesManager
        templates={templates}
        salonName={membership.salonName}
        readOnly={!!membership.viewOnly}
      />
    </>
  );
}
