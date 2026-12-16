import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { waStatus } from '@/server/whatsapp';
import { campaignTemplates } from '@/server/wa';
import { getThread, listThreads, markThreadRead, type InboxFilter } from '@/server/inbox';
import { appUrl } from '@/server/notify';
import WaHeader from '../WaHeader';
import InboxView from './InboxView';

export const metadata = { title: 'WhatsApp inbox' };

const FILTERS: InboxFilter[] = ['open', 'unread', 'done'];

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/whatsapp/inbox');
  if (!(await getEntitlements(membership.salonId)).pro) return <ProLock feature={'whatsapp'} />;
  const salonId = membership.salonId;
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f === sp.f) ?? 'open';
  const q = (sp.q ?? '').slice(0, 40);
  const threadId = sp.t && /^[0-9a-f-]{36}$/i.test(sp.t) ? sp.t : null;
  // Opening a conversation reads it (not in view-only mode, where nothing changes).
  if (threadId && !membership.viewOnly) await markThreadRead(salonId, threadId);
  const [threads, thread, templates] = await Promise.all([
    listThreads(salonId, filter, q),
    threadId ? getThread(salonId, threadId) : null,
    campaignTemplates(salonId),
  ]);
  return (
    <>
      <WaHeader
        salonId={salonId}
        active="/partner/dashboard/whatsapp/inbox"
        live={waStatus().live}
        text="Clients’ replies to your WhatsApp messages land here. Answer within 24 hours of their last message; after that WhatsApp only allows an approved template."
      />
      <InboxView
        threads={threads}
        thread={thread}
        templates={templates.map((t) => ({ id: t.id, label: t.label, body: t.body }))}
        filter={filter}
        q={q}
        bookingLink={appUrl(`/s/${membership.salonSlug}`)}
        salonName={membership.salonName}
        readOnly={!!membership.viewOnly}
      />
    </>
  );
}
