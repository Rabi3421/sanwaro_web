'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import Toggle from '@/components/ui/Toggle';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import {
  HOLDING_STATE,
  PLAN_WORDS,
  VALIDITY_PRESETS,
  daysLeft,
  savingPct,
  validityLabel,
  type PlanKind,
} from '@/lib/packages';
import type { Holding, HoldingFilter, Plan, PlanService } from '@/server/packages';
import { deletePlanAction, savePlanAction, setPlanActiveAction } from './actions';

const FILTER_LABEL: Record<HoldingFilter, string> = {
  active: 'Active',
  expired: 'Expired',
  used: 'Used up',
  all: 'All',
};

const day = (d: Date | string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(d));

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

export default function PlansManager({
  kind,
  tab,
  filter,
  q,
  plans,
  services,
  holdings,
  counts,
  readOnly,
}: {
  kind: PlanKind;
  tab: 'plans' | 'clients';
  filter: HoldingFilter;
  q: string;
  plans: Plan[];
  services: PlanService[];
  holdings: Holding[];
  counts: Record<HoldingFilter, number>;
  readOnly: boolean;
}) {
  const words = PLAN_WORDS[kind];
  const router = useRouter();
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Plan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [, start] = useTransition();

  const active = plans.filter((p) => p.active);
  const hidden = plans.filter((p) => !p.active);
  const sold = plans.reduce((a, p) => a + p.sold, 0);
  const revenue = plans.reduce((a, p) => a + p.revenue, 0);

  const toggle = (p: Plan, on: boolean) => {
    setNotice(null);
    start(async () => {
      const res = await setPlanActiveAction(p.id, on);
      if (!res.ok) return setNotice(res.error ?? 'Could not change this plan.');
      router.refresh();
    });
  };

  const tiles = [
    {
      label: `${words.many} on sale`,
      value: active.length,
      note: hidden.length ? `${hidden.length} hidden` : 'shown at the POS',
    },
    { label: 'Sold', value: sold, note: 'all time, not counting void bills' },
    { label: 'Active clients', value: counts.active, note: `holding a ${words.one} now` },
    { label: 'Revenue', value: inr(revenue), note: `from ${words.many.toLowerCase()} sold` },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name={words.icon} size={22} />
            </span>
            {words.many}
          </h1>
          <p className="mt-1 text-muted-foreground">{words.pitch}</p>
        </div>
        {!readOnly && tab === 'plans' && (
          <Button icon="PlusIcon" onClick={() => setEditing('new')} disabled={!services.length}>
            New {words.one}
          </Button>
        )}
      </div>

      <nav className="mt-6 flex gap-1 border-b border-border" aria-label={words.many}>
        {(
          [
            ['plans', `Your ${words.many.toLowerCase()}`],
            ['clients', `Clients (${counts.active} active)`],
          ] as const
        ).map(([t, label]) => (
          <Link
            key={t}
            href={t === 'plans' ? words.path : `${words.path}?tab=clients`}
            aria-current={tab === t ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
              tab === t
                ? 'border-primary text-primary-dark'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {notice}
        </p>
      )}

      {tab === 'clients' ? (
        <ClientsTab kind={kind} filter={filter} q={q} holdings={holdings} counts={counts} />
      ) : !services.length ? (
        <Card className="mt-8">
          <EmptyState
            icon="ScissorsIcon"
            title="Add services first"
            description={`A ${words.one} is built from your menu. Add services under Catalog → Services, then come back.`}
            action={<Button href="/partner/dashboard/services">Go to Services</Button>}
          />
        </Card>
      ) : active.length === 0 && hidden.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon={words.icon}
            title={`No ${words.many.toLowerCase()} yet`}
            description={
              kind === 'PACKAGE'
                ? 'Sell sessions upfront, e.g. “6 haircuts for ₹1,500” or “Bridal prep: 3 facials + 2 hair spas”. Clients come back, and you are paid now.'
                : 'Give regulars a reason to stay, e.g. “Gold: ₹999 a year, 15% off every service”. The POS takes the discount off by itself.'
            }
            action={
              !readOnly && (
                <Button icon="PlusIcon" onClick={() => setEditing('new')}>
                  Create your first {words.one}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-2xl border border-border bg-card p-5">
                <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-foreground">
                  {typeof t.value === 'number' ? t.value.toLocaleString('en-IN') : t.value}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {active.map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                readOnly={readOnly}
                onEdit={() => setEditing(p)}
                onHide={() => toggle(p, false)}
                onDelete={() => setDeleting(p)}
              />
            ))}
          </div>

          {hidden.length > 0 && (
            <div className="mt-8">
              <button
                type="button"
                onClick={() => setShowHidden((v) => !v)}
                className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                <Icon name={showHidden ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={16} />
                Hidden {words.many.toLowerCase()} ({hidden.length})
              </button>
              {showHidden && (
                <Card padding="none" className="mt-3 overflow-hidden border-dashed">
                  <ul className="divide-y divide-border">
                    {hidden.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                        <div className="min-w-[180px] flex-1">
                          <p className="font-semibold text-muted-foreground">{p.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {inr(p.price)} · {p.sold} sold · {p.activeHolders} still active
                          </p>
                        </div>
                        {!readOnly && (
                          <Button size="sm" variant="secondary" onClick={() => toggle(p, true)}>
                            Show again
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}

          <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
            <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
            Sell a {words.one} at the POS under the {words.many} tab. Changing a {words.one} here
            doesn’t change what clients already bought. Voiding the bill cancels the {words.one}.
          </p>
        </>
      )}

      <PlanForm
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        kind={kind}
        plan={editing}
        services={services}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Delete ${deleting?.name ?? ''}?`}
        description="Nobody has bought it, so it can be removed for good."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                start(async () => {
                  const res = await deletePlanAction(deleting!.id);
                  setDeleting(null);
                  if (!res.ok) return setNotice(res.error ?? 'Could not delete.');
                  router.refresh();
                })
              }
            >
              Delete
            </Button>
          </div>
        }
      />
    </>
  );
}

function PlanCard({
  plan: p,
  readOnly,
  onEdit,
  onHide,
  onDelete,
}: {
  plan: Plan;
  readOnly: boolean;
  onEdit: () => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  const worth = p.items.reduce((a, i) => a + i.sessions * i.price, 0);
  const save = savingPct(p.price, worth);
  const perks = [
    p.serviceDiscountPct ? `${p.serviceDiscountPct}% off services` : null,
    p.productDiscountPct ? `${p.productDiscountPct}% off products` : null,
    p.priorityBooking ? 'Priority booking' : null,
  ].filter((x): x is string => !!x);
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-foreground">{p.name}</h2>
          <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {validityLabel(p.validityDays)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl font-semibold tabular-nums text-foreground">
            {inr(p.price)}
          </p>
          {save > 0 && (
            <p className="text-xs">
              <s className="text-muted-foreground">{inr(worth)}</s>{' '}
              <span className="font-bold text-success-foreground">save {save}%</span>
            </p>
          )}
        </div>
      </div>
      {p.description && <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>}

      {(perks.length > 0 || p.items.length > 0) && (
        <ul className="mt-4 space-y-1.5 text-sm">
          {perks.map((x) => (
            <li key={x} className="flex items-center gap-2 text-foreground">
              <Icon name="SparklesIcon" size={16} className="flex-shrink-0 text-primary" />
              {x}
            </li>
          ))}
          {p.items.map((i) => (
            <li key={i.serviceId} className="flex items-center gap-2 text-foreground">
              <Icon name="CheckCircleIcon" size={16} className="flex-shrink-0 text-success" />
              <span className="flex-1">
                {i.sessions}× {i.name}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {inr(i.price)} each
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto pt-5">
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/60 p-3 text-center">
          <Stat label="Sold" value={p.sold.toLocaleString('en-IN')} />
          <Stat label="Active" value={p.activeHolders.toLocaleString('en-IN')} />
          <Stat label="Revenue" value={inr(p.revenue)} />
        </div>
        {!readOnly && (
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {p.sold === 0 && (
              <Button size="sm" variant="ghost" onClick={onDelete}>
                Delete
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onHide}>
              Hide
            </Button>
            <Button size="sm" variant="secondary" icon="PencilSquareIcon" onClick={onEdit}>
              Edit
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function ClientsTab({
  kind,
  filter,
  q,
  holdings,
  counts,
}: {
  kind: PlanKind;
  filter: HoldingFilter;
  q: string;
  holdings: Holding[];
  counts: Record<HoldingFilter, number>;
}) {
  const words = PLAN_WORDS[kind];
  const href = (status: HoldingFilter) =>
    `${words.path}?tab=clients&status=${status}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FILTER_LABEL) as HoldingFilter[])
            .filter((f) => kind === 'PACKAGE' || f !== 'used')
            .map((f) => (
              <Link
                key={f}
                href={href(f)}
                aria-current={filter === f ? 'true' : undefined}
                className={cn(
                  'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                  filter === f
                    ? 'border-primary bg-primary-soft text-primary-dark'
                    : 'border-border bg-card text-foreground hover:border-primary'
                )}
              >
                {FILTER_LABEL[f]} <span className="tabular-nums opacity-70">{counts[f]}</span>
              </Link>
            ))}
        </div>
        <form action={words.path} className="relative ml-auto w-full sm:w-72">
          <input type="hidden" name="tab" value="clients" />
          <input type="hidden" name="status" value={filter} />
          <Icon
            name="MagnifyingGlassIcon"
            size={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            name="q"
            defaultValue={q}
            placeholder="Client name, phone or plan"
            aria-label="Search clients"
            className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
          />
        </form>
      </div>

      <Card padding="none" className="mt-4 overflow-hidden">
        {holdings.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-muted-foreground">
            {q
              ? 'Nobody matches that search.'
              : counts.all === 0
                ? `No client has bought a ${words.one} yet. Sell one at the POS.`
                : `No ${FILTER_LABEL[filter].toLowerCase()} ${words.many.toLowerCase()}.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3">Client</th>
                  <th className="px-3 py-3">{kind === 'PACKAGE' ? 'Package' : 'Membership'}</th>
                  <th className="px-3 py-3">{kind === 'PACKAGE' ? 'Sessions' : 'Benefits'}</th>
                  <th className="px-3 py-3">Bought</th>
                  <th className="px-3 py-3">Valid till</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {holdings.map((h) => (
                  <HoldingRow key={h.id} h={h} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function HoldingRow({ h }: { h: Holding }) {
  const days = daysLeft(h.expiresAt);
  const state = HOLDING_STATE[h.state];
  const perks = [
    h.serviceDiscountPct ? `${h.serviceDiscountPct}% services` : null,
    h.productDiscountPct ? `${h.productDiscountPct}% products` : null,
    h.priorityBooking ? 'Priority' : null,
  ].filter(Boolean);
  return (
    <tr className="align-top">
      <td className="px-5 py-3">
        <Link
          href={`/partner/dashboard/customers?id=${h.customerId}`}
          className="font-semibold text-foreground hover:text-primary"
        >
          {h.customerName}
        </Link>
        {h.customerPhone && (
          <p className="text-xs tabular-nums text-muted-foreground">{h.customerPhone}</p>
        )}
      </td>
      <td className="px-3 py-3">
        <p className="font-medium text-foreground">{h.name}</p>
        <p className="text-xs tabular-nums text-muted-foreground">{inr(h.price)}</p>
      </td>
      <td className="px-3 py-3">
        {perks.length > 0 && <p className="text-xs text-foreground">{perks.join(' · ')}</p>}
        <ul className="space-y-1.5">
          {h.items.map((i) => (
            <li key={i.serviceId} className="min-w-[180px]">
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-foreground">{i.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {i.used}/{i.sessions} used
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.round((i.used * 100) / i.sessions)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </td>
      <td className="px-3 py-3 text-muted-foreground">
        {day(h.startsAt)}
        {h.billNo !== null && <p className="text-xs">Bill #{h.billNo}</p>}
      </td>
      <td className="px-3 py-3">
        {h.expiresAt ? (
          <>
            <p className="text-foreground">{day(h.expiresAt)}</p>
            {h.state === 'ACTIVE' && days !== null && (
              <p
                className={cn(
                  'text-xs',
                  days <= 7 ? 'font-bold text-warning-foreground' : 'text-muted-foreground'
                )}
              >
                {days <= 1 ? 'ends today' : `${days} days left`}
              </p>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">No expiry</span>
        )}
      </td>
      <td className="px-5 py-3 text-right">
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', state.tone)}>
          {state.label}
        </span>
      </td>
    </tr>
  );
}

// ---- create / edit ---------------------------------------------------------------------

interface ItemDraft {
  key: number;
  serviceId: string;
  sessions: string;
}
let itemSeq = 0;

function PlanForm({
  kind,
  plan,
  services,
  onClose,
  onSaved,
}: {
  kind: PlanKind;
  plan: Plan | 'new' | null;
  services: PlanService[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const words = PLAN_WORDS[kind];
  const existing = plan && plan !== 'new' ? plan : null;
  const presetDays = VALIDITY_PRESETS.map((p) => p.days as number);
  const startDays = existing ? existing.validityDays : kind === 'PACKAGE' ? 180 : 365;
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [validity, setValidity] = useState<string>(
    startDays === null ? 'none' : presetDays.includes(startDays) ? String(startDays) : 'custom'
  );
  const [customDays, setCustomDays] = useState(
    startDays !== null && !presetDays.includes(startDays) ? String(startDays) : ''
  );
  const [servicePct, setServicePct] = useState(
    existing?.serviceDiscountPct ? String(existing.serviceDiscountPct) : ''
  );
  const [productPct, setProductPct] = useState(
    existing?.productDiscountPct ? String(existing.productDiscountPct) : ''
  );
  const [priority, setPriority] = useState(existing?.priorityBooking ?? false);
  const [items, setItems] = useState<ItemDraft[]>(
    existing
      ? existing.items.map((i) => ({
          key: ++itemSeq,
          serviceId: i.serviceId,
          sessions: String(i.sessions),
        }))
      : kind === 'PACKAGE'
        ? [{ key: ++itemSeq, serviceId: '', sessions: '5' }]
        : []
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const priceOf = (id: string) => services.find((s) => s.id === id)?.price ?? 0;
  const worth = items.reduce((a, i) => a + priceOf(i.serviceId) * (Number(i.sessions) || 0), 0);
  const save = price !== '' ? savingPct(Number(price), worth) : 0;
  const categories = [...new Set(services.map((s) => s.category))];

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = {
        kind,
        name,
        description,
        price: price === '' ? NaN : Number(price),
        validityDays:
          validity === 'none'
            ? null
            : validity === 'custom'
              ? Number(customDays) || NaN
              : Number(validity),
        serviceDiscountPct: Number(servicePct) || 0,
        productDiscountPct: Number(productPct) || 0,
        priorityBooking: priority,
        items: items
          .filter((i) => i.serviceId)
          .map((i) => ({ serviceId: i.serviceId, sessions: Number(i.sessions) || 0 })),
      };
      const res = await savePlanAction(existing?.id ?? null, values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? (res.fieldErrors ? null : 'Could not save.'));
      }
      onSaved();
    });

  return (
    <Modal
      open={plan !== null}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : `New ${words.one}`}
      description={
        existing && existing.sold > 0
          ? `${existing.sold} client${existing.sold === 1 ? ' has' : 's have'} bought this. Changes apply to new sales only.`
          : undefined
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? 'Saving…' : existing ? 'Save' : `Create ${words.one}`}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[1fr,180px]">
          <Input
            label="Name"
            placeholder={kind === 'PACKAGE' ? 'e.g. Haircut pack of 6' : 'e.g. Gold membership'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            required
            autoFocus
          />
          <Input
            label="Price (₹)"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(digits(e.target.value))}
            error={errors.price}
            hint={save > 0 ? `Client saves ${save}% (${inr(worth)} value)` : 'What the client pays'}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Valid for"
            value={validity}
            onChange={(e) => setValidity(e.target.value)}
            error={validity !== 'custom' ? errors.validityDays : undefined}
          >
            {VALIDITY_PRESETS.map((p) => (
              <option key={p.days} value={p.days}>
                {p.label}
              </option>
            ))}
            <option value="custom">Number of days…</option>
            <option value="none">No expiry</option>
          </Select>
          {validity === 'custom' && (
            <Input
              label="Days"
              inputMode="numeric"
              value={customDays}
              onChange={(e) => setCustomDays(digits(e.target.value).slice(0, 4))}
              error={errors.validityDays}
              hint="Counted from the day it’s bought"
            />
          )}
        </div>

        {kind === 'MEMBERSHIP' && (
          <fieldset className="rounded-2xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold text-foreground">Member benefits</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Off every service (%)"
                inputMode="numeric"
                placeholder="0"
                value={servicePct}
                onChange={(e) => setServicePct(digits(e.target.value).slice(0, 3))}
                error={errors.serviceDiscountPct}
              />
              <Input
                label="Off products (%)"
                inputMode="numeric"
                placeholder="0"
                value={productPct}
                onChange={(e) => setProductPct(digits(e.target.value).slice(0, 3))}
                error={errors.productDiscountPct}
              />
            </div>
            <div className="mt-4">
              <Toggle
                checked={priority}
                onChange={setPriority}
                label="Priority booking"
                description="Shown on the client’s profile so the front desk fits them in first."
              />
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-foreground">
            {kind === 'PACKAGE' ? 'Services and sessions' : 'Free sessions (optional)'}
          </legend>
          {items.length > 0 && (
            <ul className="space-y-2">
              {items.map((it) => (
                <li key={it.key} className="grid grid-cols-[1fr,96px,auto] items-center gap-2">
                  <select
                    value={it.serviceId}
                    onChange={(e) =>
                      setItems((xs) =>
                        xs.map((x) => (x.key === it.key ? { ...x, serviceId: e.target.value } : x))
                      )
                    }
                    aria-label="Service"
                    className="h-11 rounded-xl border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none"
                  >
                    <option value="">Pick a service</option>
                    {categories.map((c) => (
                      <optgroup key={c} label={c}>
                        {services
                          .filter((s) => s.category === c)
                          .map((s) => (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={items.some((x) => x.key !== it.key && x.serviceId === s.id)}
                            >
                              {s.name} · {inr(s.price)}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <label className="flex h-11 items-center gap-1 rounded-xl border border-input bg-card px-3 focus-within:border-primary">
                    <input
                      value={it.sessions}
                      onChange={(e) =>
                        setItems((xs) =>
                          xs.map((x) =>
                            x.key === it.key
                              ? { ...x, sessions: e.target.value.replace(/\D/g, '').slice(0, 3) }
                              : x
                          )
                        )
                      }
                      inputMode="numeric"
                      aria-label="Sessions"
                      className="w-full min-w-0 bg-transparent text-right text-sm tabular-nums focus:outline-none"
                    />
                    <span className="text-xs text-muted-foreground">×</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger-foreground"
                    aria-label="Remove service"
                  >
                    <Icon name="XMarkIcon" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() =>
              setItems((xs) => [...xs, { key: ++itemSeq, serviceId: '', sessions: '1' }])
            }
            disabled={items.length >= 20}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dark disabled:opacity-40"
          >
            <Icon name="PlusCircleIcon" size={18} /> Add a service
          </button>
          {errors.items && (
            <p className="mt-1 text-xs font-medium text-danger-foreground">{errors.items}</p>
          )}
          {worth > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Worth {inr(worth)} at today’s menu prices.
            </p>
          )}
        </fieldset>

        <Textarea
          label="Description"
          placeholder="A line about it for your team (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
          className="min-h-[80px]"
        />

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
