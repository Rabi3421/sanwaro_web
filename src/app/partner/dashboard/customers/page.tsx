import Link from 'next/link';
import Avatar from '@/components/ui/Avatar';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import { Input, Select } from '@/components/ui/Field';
import { requireMembership } from '@/server/auth/roles';
import { getCustomer, listCustomers, type CustomerSort } from '@/server/customers';
import { formatPhone } from '@/server/phone';
import { timeAgo } from '@/lib/datetime';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import type { StaffColorIndex } from '@/types/partner';
import CustomerPanel from './CustomerPanel';

export const metadata = { title: 'Customers' };

const SORTS: { value: CustomerSort; label: string }[] = [
  { value: 'recent', label: 'Last visit' },
  { value: 'visits', label: 'Most visits' },
  { value: 'spent', label: 'Most spent' },
  { value: 'name', label: 'Name' },
];

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string; id?: string }>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/customers');
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 40);
  const sort = (SORTS.some((s) => s.value === sp.sort) ? sp.sort : 'recent') as CustomerSort;
  const id = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;

  const [list, detail] = await Promise.all([
    listCustomers(membership.salonId, { q, sort }),
    id ? getCustomer(membership.salonId, id) : null,
  ]);
  const qs = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (sort !== 'recent') p.set('sort', sort);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const s = p.toString();
    return `/partner/dashboard/customers${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Customers</h1>
      <p className="mt-1 text-muted-foreground">
        Everyone who gave a mobile number at the desk, with their visits and your team’s notes.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Customers" value={list.total.toLocaleString('en-IN')} />
        <Stat label="New this month" value={list.newThisMonth.toLocaleString('en-IN')} />
        <Stat label="Came back 2+ times" value={list.returning.toLocaleString('en-IN')} />
        <Stat
          label="Walk-ins without a number"
          value={list.anonymousVisits.toLocaleString('en-IN')}
        />
      </div>

      <form className="mt-6 flex flex-wrap gap-3" action="/partner/dashboard/customers">
        <Input
          type="text"
          inputMode="search"
          name="q"
          defaultValue={q}
          placeholder="Search by name or mobile"
          label="Search customers"
          hideLabel
          icon="MagnifyingGlassIcon"
          containerClassName="min-w-[240px] flex-1"
        />
        <Select name="sort" defaultValue={sort} label="Sort by" hideLabel>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              Sort: {s.label}
            </option>
          ))}
        </Select>
        <button className="h-12 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
          Search
        </button>
      </form>

      <div className={cn('mt-6 grid gap-6', detail && 'lg:grid-cols-[minmax(0,1fr)_420px]')}>
        {list.rows.length === 0 ? (
          <Card>
            <EmptyState
              icon="UsersIcon"
              title={q ? 'No customers match' : 'No customers yet'}
              description={
                q
                  ? 'Try part of the name or the last few digits of the number.'
                  : 'When the desk adds a walk-in with a mobile number, they show up here.'
              }
            />
          </Card>
        ) : (
          <Card padding="none" className="h-fit overflow-hidden">
            <ul className="divide-y divide-border">
              {list.rows.map((c, i) => (
                <li key={c.id}>
                  <Link
                    href={qs({ id: c.id })}
                    scroll={false}
                    className={cn(
                      'flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted',
                      detail?.id === c.id && 'bg-primary-soft hover:bg-primary-soft'
                    )}
                  >
                    <Avatar name={c.name} size="sm" colorIndex={((i % 6) + 1) as StaffColorIndex} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-bold text-foreground">
                        {c.name}
                        {c.hasNotes && (
                          <Icon
                            name="DocumentTextIcon"
                            size={14}
                            className="text-primary"
                            aria-label="Has notes"
                          />
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">{formatPhone(c.phone)}</p>
                    </div>
                    <div className="hidden text-right text-sm sm:block">
                      <p className="font-semibold tabular-nums text-foreground">
                        {c.visits} visit{c.visits === 1 ? '' : 's'}
                      </p>
                      <p className="tabular-nums text-muted-foreground">{inr(c.spent)}</p>
                    </div>
                    <p className="w-24 text-right text-xs text-muted-foreground">
                      {c.lastVisitAt ? timeAgo(c.lastVisitAt) : 'No visits'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {detail && (
          <CustomerPanel
            key={detail.id}
            closeHref={qs({})}
            customer={{
              ...detail,
              phone: detail.phone ? formatPhone(detail.phone) : null,
              waPhone: detail.phone ? detail.phone.replace(/\D/g, '') : null,
            }}
          />
        )}
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}
