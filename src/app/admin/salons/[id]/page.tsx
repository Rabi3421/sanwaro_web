import Link from 'next/link';
import { notFound } from 'next/navigation';
import Badge from '@/components/ui/Badge';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { ActivityList, Fact } from '@/components/admin/AdminBits';
import { requirePlatformRole } from '@/server/auth/session';
import { getSalonAdmin, recentActivity } from '@/server/admin';
import { formatPhone } from '@/server/phone';
import { formatDateTime, timeAgo } from '@/lib/datetime';
import { inr } from '@/lib/pay';
import SalonActions from './SalonActions';

export const metadata = { title: 'Salon' };

const CATEGORY: Record<string, string> = {
  BARBER: 'Barber shop',
  UNISEX_SALON: 'Unisex salon',
  BEAUTY_PARLOUR: 'Beauty parlour',
  SPA: 'Spa',
};
const SERVES: Record<string, string> = { MEN: 'Men', WOMEN: 'Women', UNISEX: 'Everyone' };
const ROLE: Record<string, string> = { OWNER: 'Owner', RECEPTION: 'Reception', STAFF: 'Stylist' };

export default async function AdminSalonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePlatformRole(['SUPER_ADMIN'], `/admin/salons/${id}`);
  const salon = await getSalonAdmin(id);
  if (!salon) notFound();
  const activity = await recentActivity({ salonId: id });
  const suspended = salon.status === 'SUSPENDED';

  return (
    <>
      <Link
        href="/admin/salons"
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <Icon name="ChevronLeftIcon" size={16} /> Salons
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 font-display text-3xl font-semibold text-foreground">
            {salon.name}
            <Badge
              tone={suspended ? 'danger' : salon.status === 'ACTIVE' ? 'success' : 'neutral'}
              dot
            >
              {suspended ? 'Suspended' : salon.status === 'ACTIVE' ? 'Live' : 'Draft'}
            </Badge>
          </h1>
          <p className="mt-1 text-muted-foreground">
            {CATEGORY[salon.category] ?? salon.category} · {salon.city} · joined{' '}
            {timeAgo(salon.createdAt)}
          </p>
        </div>
        {salon.status !== 'DRAFT' && (
          <SalonActions id={salon.id} name={salon.name} suspended={suspended} />
        )}
      </div>

      {suspended && (
        <div
          role="status"
          className="mt-6 rounded-2xl border border-danger bg-danger-soft px-5 py-4 text-sm text-danger-foreground"
        >
          <p className="font-bold">
            Suspended {formatDateTime(salon.suspendedAt)}
            {salon.suspendedBy && ` by ${salon.suspendedBy}`}
          </p>
          {salon.suspendedReason && <p className="mt-1">“{salon.suspendedReason}”</p>}
        </div>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
        {(
          [
            ['Revenue · 30 days', inr(salon.stats.revenue30)],
            ['Bills · 30 days', salon.stats.bills30],
            ['Visits · 30 days', salon.stats.visits30],
            ['Customers', salon.stats.customers],
            ['Services', salon.stats.services],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
              {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Details" />
          <dl className="mt-4 grid grid-cols-[auto,1fr] gap-x-6 gap-y-2.5 text-sm">
            <Fact label="Serves">{SERVES[salon.genderType] ?? salon.genderType}</Fact>
            <Fact label="Address">
              {[salon.address, salon.city, salon.pincode].filter(Boolean).join(', ')}
            </Fact>
            <Fact label="Salon phone">{salon.phone ? formatPhone(salon.phone) : null}</Fact>
            <Fact label="UPI ID">{salon.upiId}</Fact>
            <Fact label="Web address">/{salon.slug}</Fact>
            <Fact label="Application">
              {salon.applicationId ? (
                <Link
                  href={`/admin/applications/${salon.applicationId}`}
                  className="text-primary hover:text-primary-dark"
                >
                  {salon.applicationRef}
                </Link>
              ) : null}
            </Fact>
          </dl>
        </Card>

        <Card>
          <CardHeader title={`Team (${salon.members.filter((m) => m.active).length})`} />
          <ul className="mt-2 divide-y divide-border">
            {salon.members.map((m) => (
              <li key={m.userId}>
                <Link
                  href={`/admin/users/${m.userId}`}
                  className="flex items-center justify-between gap-4 py-3 text-sm hover:text-primary"
                >
                  <span className="min-w-0">
                    <span
                      className={
                        m.active
                          ? 'font-semibold text-foreground'
                          : 'font-semibold text-muted-foreground line-through'
                      }
                    >
                      {m.name ?? 'No name'}
                    </span>
                    <span className="block text-muted-foreground">
                      {[ROLE[m.role], formatPhone(m.phone), m.staffCode]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                    {m.userStatus === 'SUSPENDED' && (
                      <Badge tone="danger" size="sm">
                        Account suspended
                      </Badge>
                    )}
                    {!m.active && (
                      <Badge tone="neutral" size="sm">
                        Removed
                      </Badge>
                    )}
                    {m.lastLoginAt ? `Seen ${timeAgo(m.lastLoginAt)}` : 'Never signed in'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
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
