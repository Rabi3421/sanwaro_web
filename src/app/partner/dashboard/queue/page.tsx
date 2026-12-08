import QueueBoard from '@/components/queue/QueueBoard';
import { requireMembership } from '@/server/auth/roles';
import { getQueueBoard } from '@/server/queue';
import { sql } from '@/server/db';
import OwnerServesToggle from './OwnerServesToggle';

export const metadata = { title: 'Walk-in queue' };

export default async function OwnerQueuePage() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/queue');
  const [board, [me]] = await Promise.all([
    getQueueBoard(membership.salonId),
    sql<{ serves: boolean }[]>`
      select serves_customers as serves from salon_members where salon_id = ${membership.salonId} and user_id = ${user.id}`,
  ]);
  return (
    <QueueBoard
      board={board}
      salonName={membership.salonName}
      canReopen
      canVoid
      header={<OwnerServesToggle initial={me?.serves ?? false} />}
    />
  );
}
