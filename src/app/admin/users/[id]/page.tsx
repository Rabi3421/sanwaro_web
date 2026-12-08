import Link from 'next/link';
import { notFound } from 'next/navigation';
import Badge from '@/components/ui/Badge';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { ActivityList, Fact } from '@/components/admin/AdminBits';
import { requirePlatformRole } from '@/server/auth/session';
import { getUserAdmin, recentActivity } from '@/server/admin';
import { formatPhone } from '@/server/phone';
import { formatDateTime, timeAgo } from '@/lib/datetime';
import UserActions from './UserActions';

export const metadata = { title: 'Account' };

const ROLE: Record<string, string> = { OWNER: 'Owner', RECEPTION: 'Reception', STAFF: 'Stylist' };
const PLATFORM: Record<string, string> = {
  USER: 'Customer',
  EXECUTIVE: 'Executive',
  SUPER_ADMIN: 'Super admin',
};

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requirePlatformRole(['SUPER_ADMIN'], `/admin/users/${id}`);
  const u = await getUserAdmin(id);
  if (!u) notFound();
  const activity = await recentActivity({ userId: id });
  const suspended = u.status === 'SUSPENDED';
  const isAdmin = u.platformRole !== 'USER';

  return (
    <>
      <Link
        href="/admin/users"
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <Icon name="ChevronLeftIcon" size={16} /> Accounts
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 font-display text-3xl font-semibold text-foreground">
            {u.name ?? 'No name yet'}
            {suspended ? (
              <Badge tone="danger" dot>
                Suspended
              </Badge>
            ) : (
              <Badge tone="success" dot>
                Active
              </Badge>
            )}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {u.platformRole === 'USER' && u.roles.length > 0
              ? 'Salon team'
              : PLATFORM[u.platformRole]}{' '}
            · joined {timeAgo(u.createdAt)}
          </p>
        </div>
        <UserActions
          id={u.id}
          name={u.name ?? formatPhone(u.phone)}
          suspended={suspended}
          platformRole={u.platformRole}
          totpEnabled={u.totpEnabled}
          sessions={u.sessions}
          isOwner={u.roles.some((r) => r.role === 'OWNER')}
          isSelf={u.id === me.id}
        />
      </div>

      {suspended && (
        <div
          role="status"
          className="mt-6 rounded-2xl border border-danger bg-danger-soft px-5 py-4 text-sm text-danger-foreground"
        >
          <p className="font-bold">
            Suspended {formatDateTime(u.suspendedAt)}
            {u.suspendedBy && ` by ${u.suspendedBy}`}
          </p>
          {u.suspendedReason && <p className="mt-1">“{u.suspendedReason}”</p>}
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account" />
          <dl className="mt-4 grid grid-cols-[auto,1fr] gap-x-6 gap-y-2.5 text-sm">
            <Fact label="Mobile">{formatPhone(u.phone)}</Fact>
            <Fact label="Email">{u.email}</Fact>
            <Fact label="Last sign in">
              {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
            </Fact>
            <Fact label="Signed in on">
              {u.sessions} device{u.sessions === 1 ? '' : 's'}
            </Fact>
            <Fact label="Visits as customer">{u.bookings}</Fact>
            {isAdmin && (
              <Fact label="Two-step sign-in">{u.totpEnabled ? 'On' : 'Not set up yet'}</Fact>
            )}
          </dl>
        </Card>

        <Card>
          <CardHeader title="Salon access" />
          {u.roles.length + u.pastRoles.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Not part of any salon team.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {[
                ...u.roles.map((r) => ({ ...r, past: false })),
                ...u.pastRoles.map((r) => ({ ...r, past: true })),
              ].map((r) => (
                <li key={r.salonId + r.role + r.past}>
                  <Link
                    href={`/admin/salons/${r.salonId}`}
                    className="flex items-center justify-between gap-4 py-3 text-sm hover:text-primary"
                  >
                    <span
                      className={
                        r.past
                          ? 'font-semibold text-muted-foreground'
                          : 'font-semibold text-foreground'
                      }
                    >
                      {r.salonName}
                    </span>
                    <span className="text-muted-foreground">
                      {ROLE[r.role] ?? r.role}
                      {r.past && ' · removed'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent activity" />
        <div className="mt-2">
          <ActivityList rows={activity} />
        </div>
      </Card>
    </>
  );
}
