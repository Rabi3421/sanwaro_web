import { HistoryNote } from '@/components/plan/ProLock';
import { todayIST } from '@/server/bookings';
import { clampFrom, getEntitlements, historyFloor } from '@/server/entitlements';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { Input, Select } from '@/components/ui/Field';
import { requireMembership } from '@/server/auth/roles';
import { listBills, PAGE_SIZE, parseBillFilters, type BillFilters } from '@/server/bill-list';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import BillTable from './BillTable';

export const metadata = { title: 'Billing' };

const BASE = '/partner/dashboard/billing';

function qs(f: BillFilters, extra: Record<string, string | number | undefined> = {}) {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.mode) p.set('mode', f.mode);
  if (f.status !== 'all') p.set('status', f.status);
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined || v === '') p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { membership } = await requireMembership(['OWNER'], BASE);
  const f = parseBillFilters(sp);
  // Basic: only the last 7 days of bills, in the list and in the CSV.
  const ent = await getEntitlements(membership.salonId);
  const floor = historyFloor(ent, todayIST());
  f.from = clampFrom(f.from, floor);
  if (floor && f.to && f.to < floor) f.to = floor;
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, counts } = await listBills(membership.salonId, f, page);
  const pages = Math.max(1, Math.ceil(counts.matching / PAGE_SIZE));
  const filtered = !!(f.q || f.from || f.to || f.mode);

  const tiles = [
    {
      key: 'all',
      label: 'All bills',
      value: counts.all,
      note: `${inr(counts.collected)} collected`,
      tone: 'text-primary-dark',
    },
    {
      key: 'paid',
      label: 'Paid',
      value: counts.paid,
      note: 'fully paid',
      tone: 'text-success-foreground',
    },
    {
      key: 'due',
      label: 'Due',
      value: counts.due,
      note: `${inr(counts.outstanding)} to collect`,
      tone: 'text-warning-foreground',
    },
    {
      key: 'void',
      label: 'Void',
      value: counts.void,
      note: 'cancelled by the owner',
      tone: 'text-danger-foreground',
    },
  ] as const;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Icon name="ReceiptPercentIcon" size={22} />
          </span>
          Billing
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 font-sans text-sm font-bold text-primary-dark">
            {counts.all}
          </span>
        </h1>
        <a
          href={`${BASE}/export${qs(f)}`}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-bold text-foreground transition-colors hover:bg-muted"
        >
          <Icon name="ArrowDownTrayIcon" size={16} /> Export CSV
        </a>
      </div>
      {floor && <HistoryNote days={ent.historyDays!} />}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => {
          const on = f.status === t.key;
          return (
            <Link
              key={t.key}
              href={`${BASE}${qs(f, { status: t.key === 'all' ? undefined : t.key, page: undefined })}`}
              aria-current={on ? 'true' : undefined}
              className={cn(
                'rounded-2xl border bg-card p-5 transition-colors',
                on
                  ? 'border-primary ring-2 ring-primary-soft'
                  : 'border-border hover:border-primary'
              )}
            >
              <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
              <p className={cn('mt-1 font-display text-3xl font-semibold tabular-nums', t.tone)}>
                {t.value.toLocaleString('en-IN')}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
            </Link>
          );
        })}
      </div>

      <form
        method="get"
        action={BASE}
        className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-[1.6fr,1fr,1fr,1fr,auto] md:items-end md:p-5"
      >
        {f.status !== 'all' && <input type="hidden" name="status" value={f.status} />}
        <Input
          name="q"
          label="Search"
          icon="MagnifyingGlassIcon"
          placeholder="Customer name, phone or bill no."
          defaultValue={f.q}
          className="h-11"
        />
        <Input type="date" name="from" label="From" defaultValue={f.from ?? ''} className="h-11" />
        <Input type="date" name="to" label="To" defaultValue={f.to ?? ''} className="h-11" />
        <Select name="mode" label="Paid by" defaultValue={f.mode} className="h-11">
          <option value="">Any</option>
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="CARD">Card</option>
        </Select>
        <div className="flex gap-2">
          <button className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary-dark">
            Apply
          </button>
          {filtered && (
            <Link
              href={`${BASE}${f.status !== 'all' ? `?status=${f.status}` : ''}`}
              className="flex h-11 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      <BillTable
        rows={rows.map((r) => ({
          ...r,
          paidAt: r.paidAt.toISOString(),
          voidedAt: r.voidedAt ? r.voidedAt.toISOString() : null,
        }))}
        salonName={membership.salonName}
        canEdit={!membership.viewOnly}
        emptyText={
          counts.all === 0
            ? 'No bills yet. Bills appear here when you check out in the POS or take payment in the walk-in queue.'
            : 'No bills match these filters.'
        }
      />

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
          <p className="text-muted-foreground">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, counts.matching)} of{' '}
            {counts.matching}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`${BASE}${qs(f, { page: page - 1 })}`}
                className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold hover:bg-muted"
              >
                Previous
              </Link>
            )}
            {page < pages && (
              <Link
                href={`${BASE}${qs(f, { page: page + 1 })}`}
                className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold hover:bg-muted"
              >
                Next
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
