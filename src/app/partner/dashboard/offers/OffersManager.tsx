'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import Toggle from '@/components/ui/Toggle';
import { Input, Textarea } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import {
  OFFER_SCOPES,
  OFFER_STATE,
  cleanCode,
  offerHeadline,
  todayIst,
  type OfferKind,
  type OfferScope,
  type OfferState,
} from '@/lib/offers';
import type { Offer } from '@/server/offers';
import type { PlanService } from '@/server/packages';
import { deleteOfferAction, saveOfferAction, setOfferActiveAction } from './actions';

type Filter = 'all' | OfferState;

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(`${iso}T00:00:00`)
  );
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 7);

/** The conditions of an offer, in plain words. */
function terms(o: Offer, services: PlanService[]) {
  const scope =
    o.appliesTo === 'SOME_SERVICES'
      ? `On ${o.serviceIds
          .map((id) => services.find((s) => s.id === id)?.name)
          .filter(Boolean)
          .join(', ')}`
      : (OFFER_SCOPES.find((s) => s.value === o.appliesTo)?.label ?? '');
  return [
    scope,
    o.minBill ? `Min. bill ${inr(o.minBill)}` : null,
    o.newClientsOnly ? 'New clients only' : null,
    o.perClientLimit ? `${o.perClientLimit} per client` : null,
    o.endsOn ? `${day(o.startsOn)} – ${day(o.endsOn)}` : `From ${day(o.startsOn)}`,
  ].filter((x): x is string => !!x);
}

export default function OffersManager({
  offers,
  services,
  salonName,
  readOnly,
}: {
  offers: Offer[];
  services: PlanService[];
  salonName: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Offer | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [, start] = useTransition();

  const live = offers.filter((o) => o.state === 'LIVE');
  const uses = offers.reduce((a, o) => a + o.uses, 0);
  const given = offers.reduce((a, o) => a + o.discountGiven, 0);
  const billed = offers.reduce((a, o) => a + o.billed, 0);
  const shown = filter === 'all' ? offers : offers.filter((o) => o.state === filter);
  const count = (f: Filter) =>
    f === 'all' ? offers.length : offers.filter((o) => o.state === f).length;

  const toggle = (o: Offer, on: boolean) => {
    setNotice(null);
    start(async () => {
      const res = await setOfferActiveAction(o.id, on);
      if (!res.ok) return setNotice(res.error ?? 'Could not change this offer.');
      router.refresh();
    });
  };

  const copy = (code: string) => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(code);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  const shareText = (o: Offer) =>
    `${salonName}: ${o.name}! ${offerHeadline(o)}${o.code ? ` with code ${o.code}` : ''}. ${terms(
      o,
      services
    ).join(' · ')}.`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="TicketIcon" size={22} />
            </span>
            Offers and promo codes
          </h1>
          <p className="mt-1 text-muted-foreground">
            Festive deals, first-visit discounts and codes to share. Apply one to a bill at the POS;
            limits and dates are checked for you.
          </p>
        </div>
        {!readOnly && (
          <Button icon="PlusIcon" onClick={() => setEditing('new')}>
            New offer
          </Button>
        )}
      </div>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {notice}
        </p>
      )}

      {offers.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon="TicketIcon"
            title="No offers yet"
            description="Try “20% off your first visit” for new clients, or a Diwali code like DIWALI15 to share on WhatsApp."
            action={
              !readOnly && (
                <Button icon="PlusIcon" onClick={() => setEditing('new')}>
                  Create your first offer
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Live now',
                value: live.length.toLocaleString('en-IN'),
                note: 'usable at the POS today',
              },
              {
                label: 'Times used',
                value: uses.toLocaleString('en-IN'),
                note: 'on bills that aren’t void',
              },
              { label: 'Discount given', value: inr(given), note: 'from offers' },
              { label: 'Billed with offers', value: inr(billed), note: 'after the discount' },
            ].map((t) => (
              <div key={t.label} className="rounded-2xl border border-border bg-card p-5">
                <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-foreground">
                  {t.value}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {(['all', 'LIVE', 'SCHEDULED', 'PAUSED', 'ENDED', 'USED_UP'] as Filter[])
              .filter((f) => f === 'all' || count(f) > 0)
              .map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                    filter === f
                      ? 'border-primary bg-primary-soft text-primary-dark'
                      : 'border-border bg-card text-foreground hover:border-primary'
                  )}
                >
                  {f === 'all' ? 'All' : OFFER_STATE[f].label}{' '}
                  <span className="tabular-nums opacity-70">{count(f)}</span>
                </button>
              ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {shown.map((o) => {
              const st = OFFER_STATE[o.state];
              const over = o.state === 'ENDED' || o.state === 'USED_UP';
              return (
                <Card
                  key={o.id}
                  padding="none"
                  className={cn('flex overflow-hidden', over && 'opacity-70')}
                >
                  {/* Coupon stub */}
                  <div className="flex w-32 flex-shrink-0 flex-col items-center justify-center border-r-2 border-dashed border-border bg-primary-soft/60 px-3 py-5 text-center">
                    <p className="font-display text-3xl font-semibold leading-none text-primary-dark">
                      {o.kind === 'PERCENT' ? `${o.value}%` : inr(o.value)}
                    </p>
                    <p className="mt-1 text-xs font-bold uppercase tracking-wider text-primary-dark">
                      off
                    </p>
                    {o.maxDiscount && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        up to {inr(o.maxDiscount)}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold leading-snug text-foreground">{o.name}</h2>
                      <span
                        className={cn(
                          'flex-shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold',
                          st.tone
                        )}
                      >
                        {st.label}
                      </span>
                    </div>
                    {o.code ? (
                      <button
                        type="button"
                        onClick={() => copy(o.code!)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-primary px-2.5 py-1 font-mono text-sm font-bold text-primary-dark hover:bg-primary-soft"
                        title="Copy code"
                      >
                        {o.code}
                        <Icon
                          name={copied === o.code ? 'CheckIcon' : 'DocumentDuplicateIcon'}
                          size={14}
                        />
                      </button>
                    ) : (
                      <p className="mt-2 text-xs text-muted-foreground">
                        No code: pick it at the POS
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {terms(o, services).join(' · ')}
                    </p>
                    {o.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{o.description}</p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="font-semibold text-foreground">
                        {o.uses}
                        {o.usageLimit ? ` / ${o.usageLimit}` : ''} used
                      </span>
                      <span className="text-muted-foreground">{inr(o.discountGiven)} given</span>
                      {o.showOnline && (
                        <span className="inline-flex items-center gap-1 text-success-foreground">
                          <Icon name="GlobeAltIcon" size={14} /> On your page
                        </span>
                      )}
                    </div>
                    {o.usageLimit && (
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.min(100, Math.round((o.uses * 100) / o.usageLimit))}%`,
                          }}
                        />
                      </div>
                    )}
                    {!readOnly && (
                      <div className="mt-3 flex flex-wrap justify-end gap-1.5">
                        {!over && (
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(shareText(o))}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Icon name="ChatBubbleOvalLeftEllipsisIcon" size={14} /> Share
                          </a>
                        )}
                        {o.uses === 0 && (
                          <Button size="sm" variant="ghost" onClick={() => setDeleting(o)}>
                            Delete
                          </Button>
                        )}
                        {o.active ? (
                          <Button size="sm" variant="ghost" onClick={() => toggle(o, false)}>
                            Pause
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => toggle(o, true)}>
                            Resume
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          icon="PencilSquareIcon"
                          onClick={() => setEditing(o)}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
            <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
            One offer per bill. It comes off after any member discount, never on packages or
            memberships, and voiding the bill gives the use back.
          </p>
        </>
      )}

      <OfferForm
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        offer={editing}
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
        description="It was never used, so it can be removed for good."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                start(async () => {
                  const res = await deleteOfferAction(deleting!.id);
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

function randomCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
}

function OfferForm({
  offer,
  services,
  onClose,
  onSaved,
}: {
  offer: Offer | 'new' | null;
  services: PlanService[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = offer && offer !== 'new' ? offer : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [code, setCode] = useState(existing?.code ?? '');
  const [kind, setKind] = useState<OfferKind>(existing?.kind ?? 'PERCENT');
  const [value, setValue] = useState(existing ? String(existing.value) : '');
  const [cap, setCap] = useState(existing?.maxDiscount ? String(existing.maxDiscount) : '');
  const [minBill, setMinBill] = useState(existing?.minBill ? String(existing.minBill) : '');
  const [scope, setScope] = useState<OfferScope>(existing?.appliesTo ?? 'ALL');
  const [picked, setPicked] = useState<string[]>(existing?.serviceIds ?? []);
  const [startsOn, setStartsOn] = useState(existing?.startsOn ?? todayIst());
  const [endsOn, setEndsOn] = useState(existing?.endsOn ?? '');
  const [usageLimit, setUsageLimit] = useState(
    existing?.usageLimit ? String(existing.usageLimit) : ''
  );
  const [perClient, setPerClient] = useState(
    existing ? (existing.perClientLimit ? String(existing.perClientLimit) : '') : '1'
  );
  const [newOnly, setNewOnly] = useState(existing?.newClientsOnly ?? false);
  const [online, setOnline] = useState(existing?.showOnline ?? false);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const categories = [...new Set(services.map((s) => s.category))];
  const numOrNull = (v: string) => (v === '' ? null : Number(v));

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const res = await saveOfferAction(existing?.id ?? null, {
        name,
        code,
        kind,
        value: value === '' ? NaN : Number(value),
        maxDiscount: kind === 'PERCENT' ? numOrNull(cap) : null,
        minBill: Number(minBill) || 0,
        appliesTo: scope,
        serviceIds: scope === 'SOME_SERVICES' ? picked : [],
        startsOn,
        endsOn: endsOn || null,
        usageLimit: numOrNull(usageLimit),
        perClientLimit: numOrNull(perClient),
        newClientsOnly: newOnly,
        showOnline: online,
        description,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(
          res.error ?? (res.fieldErrors ? 'Check the fields marked in red.' : 'Could not save.')
        );
      }
      onSaved();
    });

  return (
    <Modal
      open={offer !== null}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : 'New offer'}
      description={
        existing && existing.uses > 0
          ? `Used ${existing.uses} time${existing.uses === 1 ? '' : 's'}. Changes apply to new bills only.`
          : undefined
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? 'Saving…' : existing ? 'Save' : 'Create offer'}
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
        <div className="grid gap-4 sm:grid-cols-[1fr,200px]">
          <Input
            label="Offer name"
            placeholder="e.g. First visit 20% off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            required
            autoFocus
          />
          <div className="flex flex-col gap-1.5">
            <Input
              label="Promo code"
              placeholder="e.g. WELCOME20"
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
              error={errors.code}
              className="font-mono uppercase"
              hint="Optional"
            />
            <button
              type="button"
              onClick={() => setCode(randomCode())}
              className="self-start text-xs font-semibold text-primary hover:text-primary-dark"
            >
              Make one up
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-semibold text-foreground">Discount</legend>
            <div className="grid h-12 grid-cols-2 rounded-xl border border-input p-1">
              {(['PERCENT', 'FLAT'] as OfferKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  aria-pressed={kind === k}
                  className={cn(
                    'rounded-lg text-sm font-bold transition-colors',
                    kind === k
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {k === 'PERCENT' ? '% off' : '₹ off'}
                </button>
              ))}
            </div>
          </fieldset>
          <Input
            label={kind === 'PERCENT' ? 'Percent' : 'Amount (₹)'}
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(digits(e.target.value).slice(0, kind === 'PERCENT' ? 3 : 6))}
            error={errors.value}
            required
          />
          {kind === 'PERCENT' ? (
            <Input
              label="Up to (₹)"
              inputMode="numeric"
              placeholder="No cap"
              value={cap}
              onChange={(e) => setCap(digits(e.target.value))}
              error={errors.maxDiscount}
              hint="Most it can take off"
            />
          ) : (
            <div />
          )}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-foreground">Applies to</legend>
          <div className="grid gap-2 sm:grid-cols-4">
            {OFFER_SCOPES.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setScope(s.value)}
                aria-pressed={scope === s.value}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors',
                  scope === s.value
                    ? 'border-primary bg-primary-soft text-primary-dark'
                    : 'border-border hover:border-primary'
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          {scope === 'SOME_SERVICES' && (
            <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-border p-3">
              {categories.map((c) => (
                <div key={c} className="mb-2 last:mb-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {c}
                  </p>
                  <div className="mt-1 grid gap-1 sm:grid-cols-2">
                    {services
                      .filter((s) => s.category === c)
                      .map((s) => (
                        <label
                          key={s.id}
                          className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-muted"
                        >
                          <input
                            type="checkbox"
                            checked={picked.includes(s.id)}
                            onChange={(e) =>
                              setPicked((p) =>
                                e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)
                              )
                            }
                            className="accent-[#B56F4A]"
                          />
                          <span className="flex-1">{s.name}</span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {inr(s.price)}
                          </span>
                        </label>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {errors.serviceIds && (
            <p className="mt-1 text-xs font-medium text-danger-foreground">{errors.serviceIds}</p>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Starts"
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            error={errors.startsOn}
            required
          />
          <Input
            label="Ends"
            type="date"
            value={endsOn}
            min={startsOn}
            onChange={(e) => setEndsOn(e.target.value)}
            error={errors.endsOn}
            hint="Empty = no end date"
          />
          <Input
            label="Minimum bill (₹)"
            inputMode="numeric"
            placeholder="0"
            value={minBill}
            onChange={(e) => setMinBill(digits(e.target.value))}
            error={errors.minBill}
            hint="On what the offer covers"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Total uses"
            inputMode="numeric"
            placeholder="No limit"
            value={usageLimit}
            onChange={(e) => setUsageLimit(digits(e.target.value))}
            error={errors.usageLimit}
            hint="e.g. first 50 clients"
          />
          <Input
            label="Uses per client"
            inputMode="numeric"
            placeholder="No limit"
            value={perClient}
            onChange={(e) => setPerClient(digits(e.target.value).slice(0, 3))}
            error={errors.perClientLimit}
            hint="Needs the client’s mobile number at billing"
          />
        </div>

        <div className="space-y-3 rounded-2xl border border-border p-4">
          <Toggle
            checked={newOnly}
            onChange={setNewOnly}
            label="New clients only"
            description="For someone with no earlier visit or bill at your salon."
          />
          <Toggle
            checked={online}
            onChange={setOnline}
            label="Show on my Sanwaro page"
            description="Listed on your salon page while it’s live, so clients can mention it."
          />
        </div>

        <Textarea
          label="Terms or note"
          placeholder="e.g. Can’t be combined with other deals (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
          className="min-h-[72px]"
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
