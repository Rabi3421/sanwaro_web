import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import { FilterChips, SearchForm } from '@/components/admin/AdminBits';
import { requirePlatformRole } from '@/server/auth/session';
import { listSalons } from '@/server/admin';
import { formatPhone } from '@/server/phone';
import { timeAgo } from '@/lib/datetime';
import { inr } from '@/lib/pay';
import { salonPlans } from '@/server/subscription';
import { statusLabel } from '@/lib/plans';

export const metadata = { title: 'Salons' };

const TABS = [
  { key: 'live', label: 'Live' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'all', label: 'All' },
] as const;

export default async function AdminSalonsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requirePlatformRole(['SUPER_ADMIN'], '/admin/salons');
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 60);
  const status = TABS.find((t) => t.key === sp.status)?.key ?? 'live';
  const { rows, counts } = await listSalons({ q, status });
  const plans = await salonPlans(rows.map((r) => r.id));
  const href = (s: string) => {
    const p = new URLSearchParams();
    if (s !== 'live') p.set('status', s);
    if (q) p.set('q', q);
    const str = p.toString();
    return `/admin/salons${str ? `?${str}` : ''}`;
  };

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Salons</h1>
      <p className="mt-1 text-muted-foreground">
        Every salon on Sanwaro. Open one to see its team, suspend it, or view its dashboard.
      </p>

      <div className="mt-8 space-y-4">
        <FilterChips
          active={status}
          items={TABS.map((t) => ({
            key: t.key,
            label: t.label,
            count: counts[t.key],
            href: href(t.key),
          }))}
        />
        <SearchForm
          action="/admin/salons"
          q={q}
          placeholder="Salon, city, owner name or mobile"
          keep={{ status: status === 'live' ? undefined : status }}
        />
      </div>

      <Card padding="none" className="mt-6 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-muted-foreground">
            {q ? 'No salons match that search.' : 'No salons here.'}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/salons/${r.id}`}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-secondary"
                >
                  <div className="min-w-[200px] flex-1">
                    <p className="truncate font-bold text-foreground">{r.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {[r.city, r.ownerName, r.ownerPhone && formatPhone(r.ownerPhone)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-5 text-sm text-muted-foreground">
                    <span className="w-16 tabular-nums">{r.team} team</span>
                    <span
                      className="w-28 text-right tabular-nums"
                      title="Bills in the last 30 days"
                    >
                      {r.bills30} bills · 30d
                    </span>
                    <span className="w-20 text-right font-semibold tabular-nums text-foreground">
                      {inr(r.revenue30)}
                    </span>
                    <span className="w-44 text-right">
                      {(() => {
                        const p = plans.get(r.id);
                        if (!p) return <span>No plan</span>;
                        const l = statusLabel(p);
                        return (
                          <Badge
                            tone={
                              l.tone === 'ok' ? 'success' : l.tone === 'warn' ? 'warning' : 'danger'
                            }
                          >
                            {l.text}
                          </Badge>
                        );
                      })()}
                    </span>
                    <span className="w-24 text-right">Joined {timeAgo(r.createdAt)}</span>
                    <span className="w-24 text-right">
                      <Badge
                        tone={
                          r.status === 'ACTIVE'
                            ? 'success'
                            : r.status === 'SUSPENDED'
                              ? 'danger'
                              : 'neutral'
                        }
                        dot
                      >
                        {r.status === 'ACTIVE'
                          ? 'Live'
                          : r.status === 'SUSPENDED'
                            ? 'Suspended'
                            : 'Draft'}
                      </Badge>
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
