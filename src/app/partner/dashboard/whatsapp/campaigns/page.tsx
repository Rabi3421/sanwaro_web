import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import Card from '@/components/ui/Card';
import { requireMembership } from '@/server/auth/roles';
import { waStatus } from '@/server/whatsapp';
import { campaignTemplates, listCampaigns, messageLog } from '@/server/wa';
import WaHeader from '../WaHeader';
import MessageLog from '../MessageLog';
import CampaignsManager from './CampaignsManager';

export const metadata = { title: 'WhatsApp campaigns' };

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(
    ['OWNER'],
    '/partner/dashboard/whatsapp/campaigns'
  );
  if (!(await getEntitlements(membership.salonId)).pro) return <ProLock feature={'whatsapp'} />;
  const salonId = membership.salonId;
  const sp = await searchParams;
  const [campaigns, templates] = await Promise.all([
    listCampaigns(salonId),
    campaignTemplates(salonId),
  ]);
  const open = campaigns.find((c) => c.id === sp.c) ?? null;
  const log = open ? await messageLog(salonId, { campaignId: open.id, limit: 200 }) : [];
  return (
    <>
      <WaHeader
        salonId={membership.salonId}
        active="/partner/dashboard/whatsapp/campaigns"
        live={waStatus().live}
        text="Send one approved message to a group of clients, now or at a time you pick. Clients who opted out or are blocked are left out."
      />
      <CampaignsManager
        campaigns={campaigns}
        templates={templates}
        salonName={membership.salonName}
        openId={open?.id ?? null}
        readOnly={!!membership.viewOnly}
      />
      {open && (
        <Card padding="none" className="mt-6">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-xl font-semibold text-foreground">
              Messages in “{open.name}”
            </h2>
          </div>
          <MessageLog rows={log} />
        </Card>
      )}
    </>
  );
}
