import Link from 'next/link';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import { FilterChips, SearchForm } from '@/components/admin/AdminBits';
import { requirePlatformRole } from '@/server/auth/session';
import { listUsers, type UserKind } from '@/server/admin';
import { formatPhone } from '@/server/phone';
import { timeAgo } from '@/lib/datetime';
import type { StaffColorIndex } from '@/types/partner';

export const metadata = { title: 'Accounts' };

const TABS: { key: UserKind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'customers', label: 'Customers' },
  { key: 'team', label: 'Salon teams' },
  { key: 'admins', label: 'Admins' },
  { key: 'suspended', label: 'Suspended' },
];

const ROLE_LABEL = { OWNER: 'Owner', RECEPTION: 'Reception', STAFF: 'Stylist' } as const;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string }>;
}) {
  await requirePlatformRole(['SUPER_ADMIN'], '/admin/users');
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 60);
  const kind = TABS.find((t) => t.key === sp.kind)?.key ?? 'all';
  const { rows, counts } = await listUsers({ q, kind });
  const href = (k: string) => {
    const p = new URLSearchParams();
    if (k !== 'all') p.set('kind', k);
    if (q) p.set('q', q);
    const s = p.toString();
    return `/admin/users${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Accounts</h1>
      <p className="mt-1 text-muted-foreground">
        Everyone who has signed in: customers, salon teams and admins.
      </p>

      <div className="mt-8 space-y-4">
        <FilterChips
          active={kind}
          items={TABS.map((t) => ({
            key: t.key,
            label: t.label,
            count: counts[t.key],
            href: href(t.key),
          }))}
        />
        <SearchForm
          action="/admin/users"
          q={q}
          placeholder="Name, email or mobile"
          keep={{ kind: kind === 'all' ? undefined : kind }}
        />
      </div>

      <Card padding="none" className="mt-6 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-muted-foreground">
            {q ? 'No accounts match that search.' : 'No accounts here.'}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((u, i) => (
              <li key={u.id}>
                <Link
                  href={`/admin/users/${u.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-secondary"
                >
                  <Avatar
                    name={u.name ?? '?'}
                    size="sm"
                    colorIndex={((i % 6) + 1) as StaffColorIndex}
                  />
                  <div className="min-w-[180px] flex-1">
                    <p className="truncate font-bold text-foreground">{u.name ?? 'No name yet'}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[formatPhone(u.phone), u.email].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {u.platformRole === 'SUPER_ADMIN' && (
                      <Badge tone="primary" size="sm">
                        Super admin
                      </Badge>
                    )}
                    {u.platformRole === 'EXECUTIVE' && (
                      <Badge tone="primary" size="sm">
                        Executive
                      </Badge>
                    )}
                    {u.roles.slice(0, 2).map((r) => (
                      <Badge key={r.salonId + r.role} tone="outline" size="sm">
                        {ROLE_LABEL[r.role]} · {r.salonName}
                      </Badge>
                    ))}
                    {u.roles.length > 2 && (
                      <Badge tone="outline" size="sm">
                        +{u.roles.length - 2}
                      </Badge>
                    )}
                    {u.status === 'SUSPENDED' && (
                      <Badge tone="danger" size="sm" dot>
                        Suspended
                      </Badge>
                    )}
                  </div>
                  <p className="w-28 text-right text-xs text-muted-foreground">
                    {u.lastLoginAt ? `Seen ${timeAgo(u.lastLoginAt)}` : 'Never signed in'}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
