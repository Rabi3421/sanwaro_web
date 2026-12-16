import { getEntitlements } from '@/server/entitlements';
import { HistoryNote } from '@/components/plan/ProLock';
import Link from 'next/link';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { BarList, ColumnChart } from '@/components/charts/Charts';
import { requireMembership } from '@/server/auth/roles';
import { getAnalytics, RANGES, type RangeKey } from '@/server/analytics';
import { todayIST } from '@/server/bookings';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { WEEK_DAYS } from '@/lib/onboarding';

export const metadata = { title: 'Analytics' };

const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };
const day = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`)
  );
const hourName = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;

function change(now: number, before: number) {
  if (before === 0) return now > 0 ? { text: 'New this period', up: true } : null;
  const pct = Math.round(((now - before) / before) * 100);
  return { text: `${pct >= 0 ? '+' : ''}${pct}% vs previous`, up: pct >= 0 };
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/analytics');
  const sp = await searchParams;
  // Basic sees only the last 7 days; any other range is turned into that on the server.
  const ent = await getEntitlements(membership.salonId);
  const limited = ent.historyDays !== null;
  const asked = (RANGES.some((r) => r.value === sp.range) ? sp.range : '30d') as RangeKey;
  const range: RangeKey = limited ? '7d' : asked;
  const a = await getAnalytics(membership.salonId, range, todayIST());
  const revChange = limited ? null : change(a.totals.revenue, a.previous.revenue);
  const billChange = limited ? null : change(a.totals.bills, a.previous.bills);
  const empty = a.totals.bills === 0;

  const everyNth = Math.ceil(a.daily.length / 8);
  const busiestHour = [...a.hours].sort((x, y) => y.visits - x.visits)[0];
  const busiestDay = [...a.weekdays].sort((x, y) => y.visits - x.visits)[0];
  const hourSpan = a.hours.length
    ? Array.from(
        { length: a.hours[a.hours.length - 1].hour - a.hours[0].hour + 1 },
        (_, i) => a.hours[0].hour + i
      )
    : [];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Analytics</h1>
          <p className="mt-1 text-muted-foreground">
            {day(a.from, { day: 'numeric', month: 'short' })} –{' '}
            {day(a.to, { day: 'numeric', month: 'short', year: 'numeric' })} · paid bills only
          </p>
          {limited && <HistoryNote days={ent.historyDays!} />}
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Date range">
          {RANGES.filter((r) => !limited || r.value === '7d').map((r) => (
            <Link
              key={r.value}
              href={`/partner/dashboard/analytics?range=${r.value}`}
              aria-current={r.value === range ? 'page' : undefined}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
                r.value === range
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
              )}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Revenue" value={inr(a.totals.revenue)} delta={revChange} />
        <Tile label="Bills" value={a.totals.bills.toLocaleString('en-IN')} delta={billChange} />
        <Tile label="Average bill" value={inr(a.totals.avgBill)} />
        <Tile
          label="Discounts given"
          value={inr(a.totals.discount)}
          note={a.missed ? `${a.missed} left without service` : undefined}
        />
      </div>

      {empty ? (
        <Card className="mt-6">
          <div className="flex flex-col items-center py-10 text-center">
            <Icon name="ChartBarIcon" size={32} className="text-muted-foreground" />
            <p className="mt-3 font-bold text-foreground">No paid bills in this period</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Bill customers from the walk-in queue and your numbers show up here.
            </p>
          </div>
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Revenue by day" />
            <div className="mt-6">
              <ColumnChart
                caption="Revenue by day"
                valueLabel="Revenue"
                format={inr}
                data={a.daily.map((d, i) => ({
                  key: d.date,
                  label: day(d.date, { weekday: 'short', day: 'numeric', month: 'short' }),
                  tick: i % everyNth === 0 ? day(d.date, { day: 'numeric', month: 'short' }) : '',
                  value: d.revenue,
                  tooltip: `${day(d.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${inr(d.revenue)} · ${d.bills} bill${d.bills === 1 ? '' : 's'}`,
                }))}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="How customers paid" />
            <div className="mt-5">
              <BarList
                caption="Revenue by payment mode"
                data={a.modes.map((m) => ({
                  label: MODE[m.mode] ?? m.mode,
                  value: m.revenue,
                  display: inr(m.revenue),
                  sub: `${Math.round((m.revenue / a.totals.revenue) * 100)}%`,
                }))}
              />
            </div>
            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-bold text-foreground">Customers</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <Row label="New" value={a.customers.newCount} />
                <Row label="Came back" value={a.customers.returningCount} />
                <Row label="Walk-ins without a number" value={a.customers.anonymous} />
              </dl>
              {a.avgWaitMin !== null && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Average wait before the chair:{' '}
                  <span className="font-semibold text-foreground">{a.avgWaitMin} min</span>
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Top services" description="Before discounts" />
            <div className="mt-5">
              <BarList
                caption="Top services by revenue"
                data={a.services.map((s) => ({
                  label: s.name,
                  value: s.revenue,
                  display: inr(s.revenue),
                  sub: `${s.count}×`,
                }))}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="By stylist" />
            <div className="mt-5">
              {a.stylists.length ? (
                <BarList
                  caption="Revenue by stylist"
                  data={a.stylists.map((s) => ({
                    label: s.name,
                    value: s.revenue,
                    display: inr(s.revenue),
                    sub: `${s.services} visit${s.services === 1 ? '' : 's'}`,
                  }))}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No stylist on these bills.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Busiest times"
              description={
                busiestHour && busiestDay
                  ? `Most bills around ${hourName(busiestHour.hour)}, and on ${WEEK_DAYS[busiestDay.dow]}`
                  : undefined
              }
            />
            <div className="mt-6">
              <ColumnChart
                caption="Bills by hour of day"
                valueLabel="Bills"
                height={120}
                data={hourSpan.map((h) => {
                  const v = a.hours.find((x) => x.hour === h)?.visits ?? 0;
                  return {
                    key: String(h),
                    label: hourName(h),
                    tick: h % 3 === 0 ? hourName(h) : '',
                    value: v,
                    tooltip: `${hourName(h)} · ${v} bill${v === 1 ? '' : 's'}`,
                  };
                })}
              />
            </div>
            <div className="mt-6">
              <ColumnChart
                caption="Bills by day of week"
                valueLabel="Bills"
                height={80}
                data={WEEK_DAYS.map((d, i) => {
                  const v = a.weekdays.find((x) => x.dow === i)?.visits ?? 0;
                  return {
                    key: d,
                    label: d,
                    tick: d,
                    value: v,
                    tooltip: `${d} · ${v} bill${v === 1 ? '' : 's'}`,
                  };
                })}
              />
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

function Tile({
  label,
  value,
  delta,
  note,
}: {
  label: string;
  value: string;
  delta?: { text: string; up: boolean } | null;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      {delta && (
        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
          <Icon
            name={delta.up ? 'ArrowTrendingUpIcon' : 'ArrowTrendingDownIcon'}
            size={14}
            className={delta.up ? 'text-success' : 'text-danger'}
          />
          {delta.text}
        </p>
      )}
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
