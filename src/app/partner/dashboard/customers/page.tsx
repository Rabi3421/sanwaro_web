import Link from 'next/link';
import Avatar from '@/components/ui/Avatar';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import { Input, Select } from '@/components/ui/Field';
import { requireMembership } from '@/server/auth/roles';
import {
  CUSTOMER_PAGE,
  getCustomer,
  listCustomers,
  parseCustomerFilters,
  type CustomerFilters,
  type CustomerSort,
} from '@/server/customers';
import { formatPhone } from '@/server/phone';
import { timeAgo } from '@/lib/datetime';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { SEGMENTS, STAGE_LABEL, STAGE_TONE } from '@/lib/clients';
import type { StaffColorIndex } from '@/types/partner';
import CustomerPanel from './CustomerPanel';
import ImportClients from './ImportClients';

export const metadata = { title: 'Clients' };

const BASE = '/partner/dashboard/customers';

const SORTS: { value: CustomerSort; label: string }[] = [
  { value: 'recent', label: 'Last visit' },
  { value: 'away', label: 'Longest away' },
  { value: 'spent', label: 'Most spent' },
  { value: 'visits', label: 'Most visits' },
  { value: 'name', label: 'Name' },
];

function qs(f: CustomerFilters, extra: Record<string, string | number | null | undefined> = {}) {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.sort !== 'recent') p.set('sort', f.sort);
  if (f.view === 'blocked') p.set('view', 'blocked');
  else if (f.segment !== 'all') p.set('segment', f.segment);
  if (f.page > 1) p.set('page', String(f.page));
  for (const [k, v] of Object.entries(extra)) {
    if (v === null || v === undefined || v === '') p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return `${BASE}${s ? `?${s}` : ''}`;
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], BASE);
  const sp = await searchParams;
  const f = parseCustomerFilters(sp);
  const id = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;

  const [list, detail] = await Promise.all([
    listCustomers(membership.salonId, f),
    id ? getCustomer(membership.salonId, id) : null,
  ]);
  const pages = Math.max(1, Math.ceil(list.matching / CUSTOMER_PAGE));
  const seg = SEGMENTS.find((s) => s.key === f.segment)!;
  const canManage = !membership.viewOnly;

  const kpis = [
    {
      label: 'Clients',
      value: list.kpi.total.toLocaleString('en-IN'),
      note: `${list.kpi.newThisMonth} new this month`,
    },
    {
      label: 'Average lifetime value',
      value: inr(list.kpi.avgLifetime),
      note: 'spent per client so far',
    },
    {
      label: 'Repeat rate',
      value: list.kpi.repeatRate === null ? '—' : `${list.kpi.repeatRate}%`,
      note: 'came back at least once',
    },
    {
      label: 'At risk',
      value: list.kpi.atRisk.toLocaleString('en-IN'),
      note: list.kpi.atRisk
        ? `${inr(list.kpi.atRiskSpend)} lifetime spend`
        : 'nobody slipping away',
      href: qs({ ...f, view: 'active', segment: 'at_risk', page: 1 }),
      warn: list.kpi.atRisk > 0,
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="UsersIcon" size={22} />
            </span>
            Clients
          </h1>
          <p className="mt-1 text-muted-foreground">
            Everyone who gave a mobile number, grouped by how often they come and how much they
            spend.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && <ImportClients />}
          <a
            href={`${BASE}/export${qs(f, { page: null }).slice(BASE.length)}`}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-bold text-foreground transition-colors hover:bg-muted"
          >
            <Icon name="ArrowDownTrayIcon" size={16} /> Export CSV
          </a>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const body = (
            <>
              <p className="text-sm font-semibold text-muted-foreground">{k.label}</p>
              <p
                className={cn(
                  'mt-1 font-display text-3xl font-semibold tabular-nums',
                  k.warn ? 'text-warning-foreground' : 'text-foreground'
                )}
              >
                {k.value}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{k.note}</p>
            </>
          );
          return k.href ? (
            <Link
              key={k.label}
              href={k.href}
              className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary"
            >
              {body}
            </Link>
          ) : (
            <div key={k.label} className="rounded-2xl border border-border bg-card p-5">
              {body}
            </div>
          );
        })}
      </div>

      {/* Segments */}
      <nav aria-label="Segments" className="mt-6 flex flex-wrap gap-2">
        {SEGMENTS.map((s) => {
          const on = f.view === 'active' && f.segment === s.key;
          return (
            <Link
              key={s.key}
              href={qs({ ...f, view: 'active', segment: s.key, page: 1 })}
              title={s.rule}
              aria-current={on ? 'true' : undefined}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors',
                on
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary'
              )}
            >
              <Icon name={s.icon} size={16} className={on ? '' : s.tone} />
              {s.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  on ? 'bg-white/20' : 'bg-muted text-muted-foreground'
                )}
              >
                {list.counts[s.key].toLocaleString('en-IN')}
              </span>
            </Link>
          );
        })}
        <Link
          href={qs({ ...f, view: 'blocked', segment: 'all', page: 1 })}
          aria-current={f.view === 'blocked' ? 'true' : undefined}
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors',
            f.view === 'blocked'
              ? 'border-danger bg-danger text-white'
              : 'border-dashed border-border bg-card text-muted-foreground hover:border-danger'
          )}
        >
          <Icon name="NoSymbolIcon" size={16} />
          Blocked
          <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
            {list.blocked}
          </span>
        </Link>
      </nav>
      <p className="mt-2 text-sm text-muted-foreground">
        {f.view === 'blocked'
          ? 'Blocked clients can’t book online. The desk can still serve them.'
          : seg.rule}
        .
      </p>

      <form className="mt-4 flex flex-wrap gap-3" action={BASE}>
        {f.view === 'blocked' ? (
          <input type="hidden" name="view" value="blocked" />
        ) : (
          f.segment !== 'all' && <input type="hidden" name="segment" value={f.segment} />
        )}
        <Input
          type="text"
          inputMode="search"
          name="q"
          defaultValue={f.q}
          placeholder="Search by name or mobile"
          label="Search clients"
          hideLabel
          icon="MagnifyingGlassIcon"
          containerClassName="min-w-[240px] flex-1"
        />
        <Select name="sort" defaultValue={f.sort} label="Sort by" hideLabel>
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
          <Card className="h-fit">
            <EmptyState
              icon="UsersIcon"
              title={f.q ? 'No clients match' : 'Nobody here yet'}
              description={
                f.q
                  ? 'Try part of the name or the last few digits of the number.'
                  : f.view === 'blocked'
                    ? 'You haven’t blocked anyone.'
                    : f.segment === 'all'
                      ? 'When the desk adds a walk-in with a mobile number, or you import a list, they show up here.'
                      : 'No client fits this group right now.'
              }
            />
          </Card>
        ) : (
          <div className="min-w-0">
            <Card padding="none" className="h-fit overflow-hidden">
              <ul className="divide-y divide-border">
                {list.rows.map((c, i) => (
                  <li key={c.id}>
                    <Link
                      href={qs(f, { id: c.id })}
                      scroll={false}
                      className={cn(
                        'flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted',
                        detail?.id === c.id && 'bg-primary-soft hover:bg-primary-soft'
                      )}
                    >
                      <Avatar
                        name={c.name}
                        size="sm"
                        colorIndex={((i % 6) + 1) as StaffColorIndex}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 font-bold text-foreground">
                          <span className="truncate">{c.name}</span>
                          {c.vip && (
                            <Icon
                              name="StarIcon"
                              variant="solid"
                              size={14}
                              className="text-gold"
                              aria-label="VIP"
                            />
                          )}
                          {c.hasNotes && (
                            <Icon
                              name="DocumentTextIcon"
                              size={14}
                              className="text-primary"
                              aria-label="Has notes"
                            />
                          )}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                          {formatPhone(c.phone)}
                          <span
                            className={cn(
                              'rounded-full px-2 py-px text-[11px] font-bold',
                              STAGE_TONE[c.stage]
                            )}
                          >
                            {STAGE_LABEL[c.stage]}
                          </span>
                          {c.noShowRisk && (
                            <span className="rounded-full bg-danger-soft px-2 py-px text-[11px] font-bold text-danger-foreground">
                              {c.noShows} no-show{c.noShows === 1 ? '' : 's'}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="hidden text-right text-sm sm:block">
                        <p className="font-semibold tabular-nums text-foreground">{inr(c.spent)}</p>
                        <p className="tabular-nums text-muted-foreground">
                          {c.visits} visit{c.visits === 1 ? '' : 's'}
                        </p>
                      </div>
                      <p className="w-24 text-right text-xs text-muted-foreground">
                        {c.lastVisitAt ? timeAgo(c.lastVisitAt) : 'No visits'}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            {pages > 1 && (
              <nav
                aria-label="Pages"
                className="mt-4 flex items-center justify-between text-sm text-muted-foreground"
              >
                <span>
                  {(f.page - 1) * CUSTOMER_PAGE + 1}–
                  {Math.min(f.page * CUSTOMER_PAGE, list.matching)} of{' '}
                  {list.matching.toLocaleString('en-IN')}
                </span>
                <span className="flex gap-2">
                  {f.page > 1 && (
                    <Link
                      href={qs(f, { page: f.page - 1 })}
                      className="rounded-full border border-border bg-card px-4 py-2 font-semibold text-foreground hover:bg-muted"
                    >
                      Previous
                    </Link>
                  )}
                  {f.page < pages && (
                    <Link
                      href={qs(f, { page: f.page + 1 })}
                      className="rounded-full border border-border bg-card px-4 py-2 font-semibold text-foreground hover:bg-muted"
                    >
                      Next
                    </Link>
                  )}
                </span>
              </nav>
            )}
            {list.anonymousVisits > 0 && f.view === 'active' && f.segment === 'all' && (
              <p className="mt-4 text-sm text-muted-foreground">
                Plus {list.anonymousVisits.toLocaleString('en-IN')} walk-in visits without a mobile
                number. Ask for a number at the desk so they show up here.
              </p>
            )}
          </div>
        )}

        {detail && (
          <CustomerPanel
            key={detail.id}
            closeHref={qs(f)}
            salonName={membership.salonName}
            canManage={canManage}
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
