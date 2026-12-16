import type React from 'react';
import Link from 'next/link';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import TrialCard from '@/components/plan/TrialCard';
import { getSalonPlan } from '@/server/subscription';
import { clampFrom, getEntitlements, historyFloor } from '@/server/entitlements';
import { HistoryNote } from '@/components/plan/ProLock';
import { Input } from '@/components/ui/Field';
import { BarList, ColumnChart, DonutChart } from '@/components/charts/Charts';
import { requireMembership } from '@/server/auth/roles';
import { sql } from '@/server/db';
import { todayIST } from '@/server/bookings';
import { getSummary, summaryRange } from '@/server/summary';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';

export const metadata = { title: 'Business summary' };

const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };
const HOME = '/partner/dashboard';

const shiftDay = (base: string, n: number) => {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fmtDay = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
const monthName = (ym: string, style: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat('en-IN', {
    month: style,
    year: style === 'long' ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${ym}-01T00:00:00Z`));
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function change(now: number, before: number) {
  if (before === 0) return now > 0 ? { text: 'new', up: true } : null;
  const p = Math.round(((now - before) / before) * 100);
  return { text: `${p >= 0 ? '+' : ''}${p}%`, up: p >= 0 };
}

export default async function BusinessSummary({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const { user, membership } = await requireMembership(['OWNER'], HOME);
  const today = todayIST();
  const asked = summaryRange(today, sp.from, sp.to);
  // Basic sees only recent days; the server moves the range, so a link can't get round it.
  const ent = await getEntitlements(membership.salonId);
  const floor = historyFloor(ent, today);
  const limited = floor !== null;
  const from = clampFrom(asked.from, floor)!;
  const to = floor && asked.to < floor ? today : asked.to;

  const [s, [setup], plan] = await Promise.all([
    getSummary(membership.salonId, from, to),
    sql<{ team: number; services: number; city: string }[]>`
      select s.city,
        (select count(*)::int from services x where x.salon_id = s.id and x.active) as services,
        (select count(*)::int from salon_members m where m.salon_id = s.id and m.active
           and m.removed_at is null and m.role <> 'OWNER') as team
      from salons s where s.id = ${membership.salonId}`,
    getSalonPlan(membership.salonId),
  ]);

  const presets = [
    { label: 'Today', from: today, to: today },
    { label: '7 days', from: shiftDay(today, -6), to: today },
    { label: '30 days', from: shiftDay(today, -29), to: today },
    { label: 'This month', from: `${today.slice(0, 8)}01`, to: today },
  ];

  const steps = [
    { done: setup.services > 0, title: 'Add your services', href: `${HOME}/services` },
    { done: setup.team > 0, title: 'Add your staff', href: `${HOME}/staff` },
    { done: user.hasPassword, title: 'Set a password', href: `${HOME}/settings` },
  ];
  const stepsLeft = steps.filter((x) => !x.done);

  const netChange = change(s.money.net, s.previousNet);
  const last = s.months[s.months.length - 1];
  const prevMonth = s.months[s.months.length - 2];
  const revTrend = change(last?.revenue ?? 0, prevMonth?.revenue ?? 0);
  const billTrend = change(last?.bills ?? 0, prevMonth?.bills ?? 0);
  const noShowRate = pct(s.noShow.count, s.noShow.due);
  const commission = s.stylists.reduce((a, x) => a + x.commission, 0);

  return (
    <>
      {sp.welcome && (
        <div className="mb-8 rounded-3xl bg-primary-deep p-6 text-white md:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold">
            Welcome to Sanwaro
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold">
            {membership.salonName} is live 🎉
          </h2>
          <p className="mt-2 text-white/80">Your account is ready. Here’s what to do next.</p>
        </div>
      )}

      {(plan.state !== 'ACTIVE' || plan.daysLeft <= 7) && (
        <div className="mb-8">
          <TrialCard s={plan} compact />
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="PresentationChartLineIcon" size={22} />
            </span>
            Business summary
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {fmtDay(from)} – {fmtDay(to)} · paid bills only
          </p>
          {limited && <HistoryNote days={ent.historyDays!} />}
        </div>
        <form method="get" action={HOME} className="flex flex-wrap items-end gap-2">
          <Input
            type="date"
            name="from"
            label="From"
            defaultValue={from}
            max={today}
            min={floor ?? undefined}
            containerClassName="w-40"
            className="h-11"
          />
          <Input
            type="date"
            name="to"
            label="To"
            defaultValue={to}
            max={today}
            min={floor ?? undefined}
            containerClassName="w-40"
            className="h-11"
          />
          <button
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary"
            aria-label="Apply dates"
            title="Apply dates"
          >
            <Icon name="ArrowPathIcon" size={18} />
          </button>
        </form>
      </div>
      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Quick ranges">
        {presets.map((p) => {
          const on = p.from === from && p.to === to;
          return (
            <Link
              key={p.label}
              href={`${HOME}?from=${p.from}&to=${p.to}`}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors',
                on
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
              )}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>

      {stepsLeft.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-dashed border-primary/40 bg-primary-soft/40 px-5 py-4 text-sm">
          <span className="font-bold text-primary-dark">Finish setting up</span>
          {steps.map((x) =>
            x.done ? (
              <span
                key={x.title}
                className="flex items-center gap-1.5 text-muted-foreground line-through"
              >
                <Icon name="CheckCircleIcon" size={16} className="text-success" /> {x.title}
              </span>
            ) : (
              <Link
                key={x.title}
                href={x.href}
                className="flex items-center gap-1.5 font-semibold text-primary hover:text-primary-dark"
              >
                <Icon name="ArrowRightCircleIcon" size={16} /> {x.title}
              </Link>
            )
          )}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Net revenue"
          value={inr(s.money.net)}
          note={`gross ${inr(s.money.gross)} · discounts ${inr(s.money.discount)}`}
          icon="CurrencyRupeeIcon"
          tone="primary"
          delta={
            !limited && netChange
              ? { ...netChange, text: `${netChange.text} vs previous period` }
              : null
          }
        />
        <Kpi
          label="Collected"
          value={inr(s.cash.collected)}
          note={
            s.cash.outstanding > 0
              ? `${inr(s.cash.outstanding)} still due on ${s.cash.open} ${s.cash.open === 1 ? 'bill' : 'bills'}`
              : `${s.money.bills} bills · average ${inr(s.money.avgBill)}`
          }
          icon="WalletIcon"
          tone="success"
          href={`${HOME}/billing?from=${from}&to=${to}${s.cash.outstanding > 0 ? '&status=due' : ''}`}
        />
        <Kpi
          label="Appointments"
          value={s.visits.total.toLocaleString('en-IN')}
          note={`${pct(s.visits.completed, s.visits.total)}% completed · ${s.visits.walkIns} walk-ins`}
          icon="CalendarDaysIcon"
          tone="gold"
          href={`${HOME}/bookings`}
        />
        <Kpi
          label="No-show rate"
          value={`${noShowRate}%`}
          note={
            s.noShow.due
              ? `${s.noShow.count} of ${s.noShow.due} online bookings`
              : 'no online bookings due yet'
          }
          icon="UserMinusIcon"
          tone={noShowRate >= 20 ? 'danger' : 'neutral'}
        />
      </div>

      {limited ? (
        <Card className="mt-6">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Icon name="LockClosedIcon" size={16} className="text-primary" />
            Monthly revenue and bills trends are part of Pro.
            <Link href="/partner/dashboard/plan" className="font-bold text-primary-dark underline">
              See plans
            </Link>
          </p>
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <TrendCard
            title="Revenue trend"
            icon="ArrowTrendingUpIcon"
            latest={inr(last?.revenue ?? 0)}
            latestLabel={last ? monthName(last.month, 'long') : ''}
            delta={revTrend}
          >
            <ColumnChart
              caption="Net revenue by month, last 6 months"
              valueLabel="Revenue"
              format={inr}
              height={190}
              data={s.months.map((m) => ({
                key: m.month,
                label: monthName(m.month, 'long'),
                tick: monthName(m.month),
                value: m.revenue,
                tooltip: `${monthName(m.month, 'long')}: ${inr(m.revenue)}`,
              }))}
            />
          </TrendCard>
          <TrendCard
            title="Bills trend"
            icon="ChartBarSquareIcon"
            latest={(last?.bills ?? 0).toLocaleString('en-IN')}
            latestLabel={last ? `bills in ${monthName(last.month, 'long')}` : ''}
            delta={billTrend}
          >
            <ColumnChart
              caption="Paid bills by month, last 6 months"
              valueLabel="Bills"
              height={190}
              barClassName="bg-chart-3"
              data={s.months.map((m) => ({
                key: m.month,
                label: monthName(m.month, 'long'),
                tick: monthName(m.month),
                value: m.bills,
                tooltip: `${monthName(m.month, 'long')}: ${m.bills} bills`,
              }))}
            />
          </TrendCard>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={<Title icon="ScissorsIcon">Top services</Title>} />
          <div className="mt-5">
            {s.services.length ? (
              <BarList
                caption="Top services by revenue"
                data={s.services.map((x) => ({
                  label: x.name,
                  value: x.revenue,
                  display: inr(x.revenue),
                  sub: `${x.count} ${x.count === 1 ? 'booking' : 'bookings'}`,
                }))}
              />
            ) : (
              <Empty text="No services billed in these dates." />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader
            title={<Title icon="UserGroupIcon">Stylist performance</Title>}
            action={
              commission > 0 ? (
                <span className="text-xs text-muted-foreground">commission {inr(commission)}</span>
              ) : null
            }
          />
          <div className="mt-5">
            {s.stylists.length ? (
              <BarList
                caption="Stylists by revenue"
                data={s.stylists.map((x) => ({
                  label: x.name,
                  value: x.revenue,
                  display: inr(x.revenue),
                  sub: `${x.visits} visits${x.commission ? ` · ${inr(x.commission)} commission` : ''}`,
                }))}
              />
            ) : (
              <Empty text="No stylist has a paid bill in these dates." />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr,1fr]">
        <Card>
          <CardHeader title={<Title icon="ChartPieIcon">Payment mix</Title>} />
          <div className="mt-5">
            {s.modes.length ? (
              <DonutChart
                caption="Revenue by payment mode"
                centerValue={inr(s.modes.reduce((a, m) => a + m.revenue, 0))}
                centerLabel="received"
                data={s.modes.map((m) => ({
                  label: MODE[m.mode] ?? m.mode,
                  value: m.revenue,
                  display: `${inr(m.revenue)} · ${m.bills} bills`,
                }))}
              />
            ) : (
              <Empty text="No payments in these dates." />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader
            title={<Title icon="UsersIcon">Clients</Title>}
            action={
              <Link
                href={`${HOME}/customers`}
                className="text-xs font-semibold text-primary hover:text-primary-dark"
              >
                View all
              </Link>
            }
          />
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <Stat label="Served" value={s.clients.unique} note="with a phone number" />
            <Stat label="New" value={s.clients.fresh} note="first paid visit" />
            <Stat label="Returning" value={s.clients.unique - s.clients.fresh} note="came back" />
            <Stat label="Cancelled" value={s.visits.cancelled} note="bookings" />
          </dl>
        </Card>
      </div>
    </>
  );
}

const toneClasses = {
  primary: { icon: 'bg-primary-soft text-primary', value: 'text-primary-dark' },
  success: { icon: 'bg-success-soft text-success-foreground', value: 'text-success-foreground' },
  gold: { icon: 'bg-warning-soft text-warning-foreground', value: 'text-foreground' },
  danger: { icon: 'bg-danger-soft text-danger-foreground', value: 'text-danger-foreground' },
  neutral: { icon: 'bg-muted text-neutral-foreground', value: 'text-foreground' },
};

function Kpi({
  label,
  value,
  note,
  icon,
  tone,
  delta,
  href,
}: {
  label: string;
  value: string;
  note: string;
  icon: string;
  tone: keyof typeof toneClasses;
  delta?: { text: string; up: boolean } | null;
  href?: string;
}) {
  const t = toneClasses[tone];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
        <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', t.icon)}>
          <Icon name={icon} size={20} />
        </span>
      </div>
      <p className={cn('-mt-1 font-display text-3xl font-semibold tabular-nums', t.value)}>
        {value}
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground">{note}</p>
      {delta && (
        <p
          className={cn(
            'mt-2 inline-flex items-center gap-1 text-xs font-bold',
            delta.up ? 'text-success-foreground' : 'text-danger-foreground'
          )}
        >
          <Icon name={delta.up ? 'ArrowTrendingUpIcon' : 'ArrowTrendingDownIcon'} size={14} />
          {delta.text}
        </p>
      )}
    </>
  );
  const cls = 'block rounded-2xl border border-border bg-card p-5 transition-colors';
  return href ? (
    <Link href={href} className={cn(cls, 'hover:border-primary')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function TrendCard({
  title,
  icon,
  latest,
  latestLabel,
  delta,
  children,
}: {
  title: string;
  icon: string;
  latest: string;
  latestLabel: string;
  delta: { text: string; up: boolean } | null;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader
        title={
          <Title icon={icon}>
            {title}{' '}
            <span className="ml-1 text-xs font-normal text-muted-foreground">last 6 months</span>
          </Title>
        }
      />
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-display text-xl font-semibold text-foreground">{latest}</span>{' '}
          {latestLabel}
        </p>
        {delta && (
          <p
            className={cn(
              'flex items-center gap-1 text-sm font-bold',
              delta.up ? 'text-success-foreground' : 'text-danger-foreground'
            )}
          >
            <Icon name={delta.up ? 'ArrowTrendingUpIcon' : 'ArrowTrendingDownIcon'} size={16} />
            {delta.text}
            <span className="font-normal text-muted-foreground">vs last month</span>
          </p>
        )}
      </div>
      <div className="mt-6">{children}</div>
    </Card>
  );
}

function Title({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <Icon name={icon} size={18} className="text-primary" />
      {children}
    </span>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-3.5">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-display text-2xl font-semibold tabular-nums text-foreground">
        {value.toLocaleString('en-IN')}
      </dd>
      <dd className="text-[11px] text-muted-foreground">{note}</dd>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>;
}
