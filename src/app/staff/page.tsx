import Image from 'next/image';
import Link from 'next/link';
import QueueBoard from '@/components/queue/QueueBoard';
import StylistQueue from '@/components/queue/StylistQueue';
import { requireMembership } from '@/server/auth/roles';
import { getQueueBoard } from '@/server/queue';

export const metadata = { title: 'Today' };

export default async function StaffHome() {
  const { user, membership, memberships } = await requireMembership(
    ['RECEPTION', 'STAFF'],
    '/staff'
  );
  const isReception = membership.role === 'RECEPTION';
  const board = await getQueueBoard(membership.salonId);

  return (
    <>
      <header className="border-b border-border bg-card">
        <div
          className={`mx-auto flex h-16 items-center justify-between px-5 ${isReception ? 'max-w-6xl' : 'max-w-xl'}`}
        >
          <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={110} height={31} />
          <div className="flex items-center gap-4 text-sm">
            <Link href="/staff/pay" className="font-semibold text-primary">
              My pay
            </Link>
            {memberships.length > 1 && (
              <Link href="/choose" className="font-semibold text-primary">
                Switch
              </Link>
            )}
            <form action="/logout" method="post">
              <button className="font-semibold text-muted-foreground hover:text-foreground">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className={`mx-auto px-5 py-6 md:py-8 ${isReception ? 'max-w-6xl' : 'max-w-xl'}`}>
        <p className="mb-4 text-sm font-semibold uppercase tracking-wider text-primary">
          {isReception ? 'Reception' : 'Stylist'} · {membership.salonName}
        </p>
        {isReception ? (
          <QueueBoard board={board} salonName={membership.salonName} canReopen />
        ) : (
          <>
            <h1 className="mb-5 font-display text-3xl font-semibold text-foreground">
              Hi {user.name?.split(' ')[0] ?? 'there'}
            </h1>
            <StylistQueue board={board} meId={user.id} salonName={membership.salonName} />
          </>
        )}
      </main>
    </>
  );
}
