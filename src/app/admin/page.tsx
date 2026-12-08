import Link from 'next/link';
import { redirect } from 'next/navigation';
import Card, { CardHeader } from '@/components/ui/Card';
import { requirePlatformRole } from '@/server/auth/session';
import { sql } from '@/server/db';
import { timeAgo } from '@/lib/datetime';
import { describeAction } from './audit/describe';

export const metadata = { title: 'Overview' };

export default async function AdminOverview() {
  const user = await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE'], '/admin');
  if (user.platformRole !== 'SUPER_ADMIN') redirect('/admin/applications');

  const [stats] = await sql<
    {
      waiting: number;
      changes: number;
      live: number;
      suspended: number;
      users: number;
      members: number;
    }[]
  >`
    select
      (select count(*)::int from salon_applications where status in ('SUBMITTED', 'IN_REVIEW')) as waiting,
      (select count(*)::int from salon_applications where status = 'CHANGES_NEEDED') as changes,
      (select count(*)::int from salons where status = 'ACTIVE') as live,
      (select count(*)::int from salons where status = 'SUSPENDED') as suspended,
      (select count(*)::int from users) as users,
      (select count(*)::int from salon_members where active and removed_at is null and role <> 'OWNER') as members`;

  const recent = await sql<
    {
      id: number;
      action: string;
      created_at: Date;
      actor: string | null;
      target_id: string | null;
    }[]
  >`
    select l.id, l.action, l.created_at, l.target_id, coalesce(u.name, u.email, u.phone) as actor
    from audit_log l left join users u on u.id = l.actor_id
    order by l.created_at desc limit 8`;

  const tiles = [
    {
      label: 'Waiting for review',
      value: stats.waiting,
      href: '/admin/applications',
      highlight: stats.waiting > 0,
    },
    { label: 'Asked for changes', value: stats.changes, href: '/admin/applications?tab=changes' },
    { label: 'Live salons', value: stats.live, href: '/admin/salons' },
    { label: 'Suspended salons', value: stats.suspended, href: '/admin/salons?status=suspended' },
    { label: 'Accounts', value: stats.users, href: '/admin/users' },
    { label: 'Staff & reception', value: stats.members, href: '/admin/users?kind=team' },
  ];

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Overview</h1>
      <p className="mt-1 text-muted-foreground">Everything on Sanwaro at a glance.</p>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {tiles.map((t) => {
          const body = (
            <Card className={t.highlight ? 'border-primary bg-primary-soft' : undefined}>
              <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
              <p className="mt-2 font-display text-4xl font-semibold text-foreground">{t.value}</p>
            </Card>
          );
          return t.href ? (
            <Link
              key={t.label}
              href={t.href}
              className="transition-transform hover:-translate-y-0.5"
            >
              {body}
            </Link>
          ) : (
            <div key={t.label}>{body}</div>
          );
        })}
      </div>

      <Card className="mt-8">
        <CardHeader
          title="Recent activity"
          action={
            <Link
              href="/admin/audit"
              className="text-sm font-semibold text-primary hover:text-primary-dark"
            >
              Full audit log
            </Link>
          }
        />
        <ul className="mt-4 divide-y divide-border">
          {recent.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">Nothing yet.</li>
          )}
          {recent.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className="text-foreground">
                <span className="font-semibold">{r.actor ?? 'Someone'}</span>{' '}
                {describeAction(r.action)}
              </span>
              <span className="whitespace-nowrap text-muted-foreground">
                {timeAgo(r.created_at)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
