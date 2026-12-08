import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import { statusTone } from './status';
import Card from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { requirePlatformRole } from '@/server/auth/session';
import { sql } from '@/server/db';
import { timeAgo } from '@/lib/datetime';
import { STATUS_LABEL, type ApplicationStatus } from '@/lib/onboarding';
import { formatPhone } from '@/server/phone';

export const metadata = { title: 'Salon applications' };

const TABS = [
  { key: 'review', label: 'To review', statuses: ['SUBMITTED', 'IN_REVIEW'] },
  { key: 'changes', label: 'Changes needed', statuses: ['CHANGES_NEEDED'] },
  { key: 'approved', label: 'Approved', statuses: ['APPROVED'] },
  { key: 'rejected', label: 'Rejected', statuses: ['REJECTED'] },
  { key: 'drafts', label: 'Unfinished', statuses: ['DRAFT'] },
] as const;

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE'], '/admin/applications');
  const { tab: tabKey } = await searchParams;
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];

  const counts = await sql<{ status: ApplicationStatus; n: number }[]>`
    select status, count(*)::int as n from salon_applications group by status`;
  const countFor = (statuses: readonly string[]) =>
    counts.filter((c) => statuses.includes(c.status)).reduce((a, c) => a + c.n, 0);

  const rows = await sql<
    {
      id: string;
      ref_code: string;
      status: ApplicationStatus;
      salon_name: string | null;
      city: string | null;
      owner_name: string | null;
      phone: string;
      submitted_at: Date | null;
      updated_at: Date;
      reviewer: string | null;
      photos: number;
    }[]
  >`
    select a.id, a.ref_code, a.status, a.salon_name, a.city, a.owner_name, u.phone,
           a.submitted_at, a.updated_at, coalesce(r.name, r.email) as reviewer,
           jsonb_array_length(a.photos)::int as photos
    from salon_applications a
    join users u on u.id = a.applicant_user_id
    left join users r on r.id = a.reviewer_id
    where a.status = any(${tab.statuses as unknown as string[]}::application_status[])
    order by coalesce(a.submitted_at, a.updated_at) ${tab.key === 'review' ? sql`asc` : sql`desc`}
    limit 200`;

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Salon applications</h1>
      <p className="mt-1 text-muted-foreground">
        Verify each salon before it goes live. Oldest first, so nobody waits too long.
      </p>

      <div className="mt-8 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const n = countFor(t.statuses);
          return (
            <Link
              key={t.key}
              href={t.key === 'review' ? '/admin/applications' : `/admin/applications?tab=${t.key}`}
              className={cn(
                'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
                t.key === tab.key
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
              <span
                className={cn(
                  'rounded-full px-2 text-xs',
                  t.key === tab.key ? 'bg-primary text-white' : 'bg-muted'
                )}
              >
                {n}
              </span>
            </Link>
          );
        })}
      </div>

      <Card padding="none" className="mt-6 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-muted-foreground">Nothing here right now.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/applications/${r.id}`}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-secondary"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-foreground">
                      {r.salon_name ?? 'Unnamed salon'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {[r.city, r.owner_name, formatPhone(r.phone)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span>{r.photos} photos</span>
                    <span className="w-24 text-right">
                      {timeAgo(r.submitted_at ?? r.updated_at)}
                    </span>
                    <span className="w-20 text-xs">{r.ref_code}</span>
                    <Badge tone={statusTone[r.status]} dot>
                      {r.status === 'IN_REVIEW' && r.reviewer
                        ? `With ${r.reviewer.split(' ')[0]}`
                        : STATUS_LABEL[r.status]}
                    </Badge>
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
