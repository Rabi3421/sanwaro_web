'use client';

import { useRouter } from 'next/navigation';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import QRCode from 'qrcode';
import Icon from '@/components/ui/AppIcon';
import { whatsappLink } from '@/components/queue/share';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import {
  cartTotals,
  gstInside,
  splitAmount,
  PAY_MODES,
  TIP_PRESETS,
  upiUrl,
  type PayMode,
  type PosMode,
} from '@/lib/pos';
import { qtyUnit, stockState } from '@/lib/products';
import {
  daysLeft,
  memberDiscount,
  savingPct,
  validityLabel,
  type BenefitUse,
  type PlanKind,
} from '@/lib/packages';
import type { CustomerHit, PosData, PosPlan, PosVisit } from '@/server/pos';
import type { Holding } from '@/server/packages';
import type { PosOffer } from '@/server/offers';
import { cleanCode, offerHeadline, splitOffer } from '@/lib/offers';
import { pointsEarned, redeemLimit, redeemProblem } from '@/lib/loyalty';
import { createSaleAction, searchCustomersAction, walletAction } from './actions';

interface CartLine {
  key: string;
  kind: 'SERVICE' | 'ITEM' | 'PACKAGE';
  serviceId?: string;
  productId?: string;
  /** A PACKAGE line: the package or membership being sold. */
  packageId?: string;
  planKind?: PlanKind;
  /** Paid from one of the client's holdings: a prepaid session or the member discount. */
  holdingId?: string;
  use?: BenefitUse;
  /** For a product: how many are in stock, the most this line can sell. */
  maxQty?: number;
  name: string;
  qty: number;
  unitPrice: number;
  discount: number;
  staffId: string | null;
}
interface PayLine {
  key: string;
  mode: PayMode;
  amount: string;
}
type Customer =
  | { type: 'GUEST' }
  | { type: 'EXISTING'; id: string; name: string; phone: string | null }
  | { type: 'NEW'; name: string; phone: string };

interface Done {
  billNo: number;
  receiptCode: string;
  total: number;
  paid: number;
  balance: number;
  phone: string | null;
  pointsEarned: number;
}

let seq = 0;
const key = () => `k${++seq}`;
const toInt = (v: string) => (v === '' ? 0 : Math.max(0, Math.floor(Number(v) || 0)));

interface Benefit {
  holdingId: string;
  use: BenefitUse;
  label: string;
  /** SESSION: sessions this line can still take; DISCOUNT: the member %. */
  left?: number;
  pct?: number;
}

/** Sessions of a service left on a holding, less what other cart lines already take. */
function sessionsLeft(h: Holding, serviceId: string, cart: CartLine[], except?: string) {
  const item = h.items.find((i) => i.serviceId === serviceId);
  if (!item) return 0;
  const taken = cart
    .filter(
      (l) =>
        l.key !== except && l.holdingId === h.id && l.use === 'SESSION' && l.serviceId === serviceId
    )
    .reduce((a, l) => a + l.qty, 0);
  return item.sessions - item.used - taken;
}

/** The ways a line can be paid for from the client's wallet. */
function benefitsFor(line: CartLine, wallet: Holding[], cart: CartLine[]): Benefit[] {
  const out: Benefit[] = [];
  if (line.kind === 'SERVICE' && line.serviceId) {
    for (const h of wallet) {
      const left = sessionsLeft(h, line.serviceId, cart, line.key);
      if (left > 0 || (line.holdingId === h.id && line.use === 'SESSION'))
        out.push({
          holdingId: h.id,
          use: 'SESSION',
          left,
          label: `${h.name}: use a session (${Math.max(left, 0)} left)`,
        });
    }
  }
  if (line.kind !== 'PACKAGE' && (line.kind === 'SERVICE' || line.productId)) {
    for (const h of wallet) {
      const pct = line.kind === 'SERVICE' ? h.serviceDiscountPct : h.productDiscountPct;
      if (pct > 0)
        out.push({ holdingId: h.id, use: 'DISCOUNT', pct, label: `${h.name}: ${pct}% off` });
    }
  }
  return out;
}

/** Use a session when one covers the line, otherwise the best member discount. */
function autoBenefit(line: CartLine, wallet: Holding[], cart: CartLine[]): CartLine {
  const options = benefitsFor(line, wallet, cart);
  const pick =
    options.find((o) => o.use === 'SESSION' && (o.left ?? 0) >= line.qty) ??
    options.filter((o) => o.use === 'DISCOUNT').sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0];
  return pick
    ? { ...line, holdingId: pick.holdingId, use: pick.use }
    : { ...line, holdingId: undefined, use: undefined };
}

/** The discount the line really gets, the way the server works it out. */
function lineDiscount(l: CartLine, wallet: Holding[]) {
  const gross = l.qty * l.unitPrice;
  const own = Math.min(l.discount, gross);
  if (l.use === 'SESSION') return gross;
  if (l.use === 'DISCOUNT') {
    const h = wallet.find((x) => x.id === l.holdingId);
    const pct = !h ? 0 : l.kind === 'SERVICE' ? h.serviceDiscountPct : h.productDiscountPct;
    return Math.max(own, memberDiscount(gross, pct));
  }
  return own;
}

const MODE_TILES: { value: PosMode | 'BOOK'; label: string; icon: string; text: string }[] = [
  { value: 'WALK_IN', label: 'Walk-in', icon: 'UserPlusIcon', text: 'Bill a service done now' },
  {
    value: 'SETTLE',
    label: 'Settle visit',
    icon: 'ClipboardDocumentCheckIcon',
    text: 'From the queue or a booking',
  },
  {
    value: 'SELL',
    label: 'Sell only',
    icon: 'ShoppingBagIcon',
    text: 'Products, packages, memberships',
  },
  { value: 'BOOK', label: 'Book & collect', icon: 'CalendarDaysIcon', text: 'Coming soon' },
];

/** What this person may do at the till: the front desk bills at menu prices by default. */
const PosRules = createContext({ lockPrices: false, ownerLinks: true, pro: true });

export default function PosTerminal({
  data,
  readOnly,
  lockPrices = false,
  ownerLinks = true,
}: {
  data: PosData;
  readOnly: boolean;
  /** Prices and typed discounts can't be changed (front desk, unless the owner allows). */
  lockPrices?: boolean;
  /** Show links to the owner's catalog pages. */
  ownerLinks?: boolean;
}) {
  return (
    <PosRules.Provider value={{ lockPrices, ownerLinks, pro: data.pro }}>
      <PosTerminalInner data={data} readOnly={readOnly} />
    </PosRules.Provider>
  );
}

function PosTerminalInner({ data, readOnly }: { data: PosData; readOnly: boolean }) {
  const router = useRouter();
  const gstRate = data.salon.gstEnabled ? data.salon.gstRate : 0;

  const [mode, setMode] = useState<PosMode>('WALK_IN');
  const [customer, setCustomer] = useState<Customer>({ type: 'GUEST' });
  const [visit, setVisit] = useState<PosVisit | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [defaultStaff, setDefaultStaff] = useState<string | null>(
    data.staff.length === 1 ? data.staff[0].userId : null
  );
  const [tip, setTip] = useState('');
  const [payments, setPayments] = useState<PayLine[]>([]);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const [pending, start] = useTransition();
  const [wallet, setWallet] = useState<Holding[]>([]);
  const [points, setPoints] = useState<number | null>(null);
  const [pointsUse, setPointsUse] = useState('');

  // The client's live packages and memberships, loaded when the client is known.
  const clientId =
    mode === 'SETTLE'
      ? (visit?.customerId ?? null)
      : customer.type === 'EXISTING'
        ? customer.id
        : null;
  useEffect(() => {
    let alive = true;
    const apply = ({ holdings: w, points }: { holdings: Holding[]; points: number | null }) => {
      if (!alive) return;
      setWallet(w);
      setPoints(points);
      setPointsUse('');
      setCart((c) => {
        const next: CartLine[] = [];
        for (const l of c) {
          const keep = l.holdingId && w.some((h) => h.id === l.holdingId);
          next.push(keep ? l : autoBenefit(l, w, next));
        }
        return next;
      });
    };
    const none = { holdings: [], points: null };
    if (!clientId) apply(none);
    else walletAction(clientId).then(apply, () => apply(none));
    return () => {
      alive = false;
    };
  }, [clientId]);

  const clientPhone =
    mode === 'SETTLE'
      ? (visit?.phone ?? null)
      : customer.type === 'EXISTING'
        ? customer.phone
        : customer.type === 'NEW'
          ? customer.phone.trim() || null
          : null;

  const [offerId, setOfferId] = useState<string | null>(null);
  const offer = offerId ? (data.offers.find((o) => o.id === offerId) ?? null) : null;
  // The same split the server makes: the offer on top of each line's own discount.
  const own = cart.map((l) => lineDiscount(l, wallet));
  const offerSplit = offer
    ? splitOffer(
        offer,
        cart.map((l, i) => ({
          kind: l.kind,
          serviceId: l.serviceId,
          productId: l.productId,
          net: l.qty * l.unitPrice - own[i],
        }))
      )
    : null;
  // Then loyalty points on what is left, checked by the same rules the server uses.
  const afterOffer = cart.map(
    (l, i) => l.qty * l.unitPrice - own[i] - (offerSplit?.perLine[i] ?? 0)
  );
  const billNet = afterOffer.reduce((a, n) => a + n, 0);
  const useN = toInt(pointsUse);
  const pointsIssue =
    useN > 0 && points !== null ? redeemProblem(data.loyalty, points, billNet, useN) : null;
  const pointsPart =
    useN > 0 && points !== null && !pointsIssue ? splitAmount(useN, afterOffer) : null;
  const priced = cart.map((l, i) => ({
    ...l,
    discount: own[i] + (offerSplit?.perLine[i] ?? 0) + (pointsPart?.[i] ?? 0),
  }));
  const totals = cartTotals(priced, toInt(tip), gstRate);
  // Who collects points on this bill: a known client, or a new one with a mobile number.
  const collects =
    data.loyalty.enabled &&
    (clientId !== null ||
      (mode !== 'SETTLE' && customer.type === 'NEW' && !!customer.phone.trim()));
  const willEarn = collects ? pointsEarned(totals.total, data.loyalty.earnPer100) : 0;
  const paid = payments.reduce((a, p) => a + toInt(p.amount), 0);
  const balance = totals.due - paid;

  const reset = (nextMode: PosMode = mode) => {
    setMode(nextMode);
    setCustomer({ type: 'GUEST' });
    setVisit(null);
    setCart([]);
    setTip('');
    setPayments([]);
    setError('');
    setDone(null);
    setOfferId(null);
    setPointsUse('');
  };

  const switchMode = (m: PosMode) => {
    if (m === mode) return;
    if (cart.length && !confirm('Start a new bill? The current cart will be cleared.')) return;
    reset(m);
  };

  const addService = (id: string) => {
    const s = data.services.find((x) => x.id === id)!;
    setCart((c) => {
      const same = c.find((l) => l.serviceId === id && l.staffId === defaultStaff);
      if (same) {
        // One more of a prepaid service only while the package still covers it.
        const h = same.use === 'SESSION' ? wallet.find((x) => x.id === same.holdingId) : null;
        if (!h || sessionsLeft(h, id, c, same.key) > same.qty)
          return c.map((l) => (l === same ? { ...l, qty: Math.min(99, l.qty + 1) } : l));
      }
      const line: CartLine = {
        key: key(),
        kind: 'SERVICE',
        serviceId: id,
        name: s.name,
        qty: 1,
        unitPrice: s.price,
        discount: 0,
        staffId: defaultStaff,
      };
      return [...c, autoBenefit(line, wallet, c)];
    });
  };

  const addProduct = (id: string) => {
    const p = data.products.find((x) => x.id === id)!;
    setCart((c) => {
      const same = c.find((l) => l.productId === id);
      if (same)
        return c.map((l) => (l === same ? { ...l, qty: Math.min(p.stock, 99, l.qty + 1) } : l));
      if (p.stock < 1) return c;
      const line: CartLine = {
        key: key(),
        kind: 'ITEM',
        productId: id,
        maxQty: p.stock,
        name: p.name,
        qty: 1,
        unitPrice: p.price,
        discount: 0,
        staffId: null,
      };
      return [...c, autoBenefit(line, wallet, c)];
    });
  };

  const addPlan = (id: string) => {
    const p = data.plans.find((x) => x.id === id)!;
    setCart((c) =>
      c.some((l) => l.packageId === id)
        ? c
        : [
            ...c,
            {
              key: key(),
              kind: 'PACKAGE',
              packageId: id,
              planKind: p.kind,
              name: p.name,
              qty: 1,
              unitPrice: p.price,
              discount: 0,
              staffId: null,
            },
          ]
    );
  };

  const addItem = (name: string, price: number, qty: number) =>
    setCart((c) => [
      ...c,
      { key: key(), kind: 'ITEM', name, qty, unitPrice: price, discount: 0, staffId: null },
    ]);

  const updateLine = (k: string, patch: Partial<CartLine>) =>
    setCart((c) => c.map((l) => (l.key === k ? { ...l, ...patch } : l)));

  const pickVisit = (v: PosVisit) => {
    setVisit(v);
    setPayments([]);
    const lines: CartLine[] = v.lines.map((l) => ({
      key: key(),
      kind: 'SERVICE' as const,
      serviceId: l.serviceId,
      name: l.name,
      qty: 1,
      unitPrice: l.price,
      discount: 0,
      staffId: v.staffId,
    }));
    // Same client as before: their wallet is already loaded, so apply it now. A new client's
    // benefits are applied when their wallet loads.
    setCart(
      v.customerId && v.customerId === clientId
        ? lines.reduce<CartLine[]>((acc, l) => [...acc, autoBenefit(l, wallet, acc)], [])
        : lines
    );
  };

  const addPayment = (m: PayMode) => {
    const rest = Math.max(0, balance);
    setPayments((p) => [...p, { key: key(), mode: m, amount: rest ? String(rest) : '' }]);
  };

  const checkout = () => {
    setError('');
    if (!cart.length) return setError('Add something to the bill first.');
    if (balance < 0) return setError('Payments add up to more than the bill.');
    if (mode === 'SETTLE' && !visit) return setError('Pick the visit to settle.');
    if (offer && offerSplit?.reason) return setError(`${offer.name}: ${offerSplit.reason}`);
    if (pointsIssue) return setError(pointsIssue);
    if (cart.some((l) => l.kind === 'PACKAGE') && !clientPhone)
      return setError(
        'A package or membership belongs to a client. Pick the client, or add their name and mobile number.'
      );
    if (
      balance > 0 &&
      !confirm(
        paid
          ? `Save the bill with ${inr(balance)} still to collect?`
          : `Save the bill as unpaid (${inr(balance)} due)?`
      )
    )
      return;
    start(async () => {
      const res = await createSaleAction({
        mode,
        appointmentId: visit?.id,
        customer:
          customer.type === 'EXISTING'
            ? { type: 'EXISTING', id: customer.id }
            : customer.type === 'NEW'
              ? { type: 'NEW', name: customer.name.trim(), phone: customer.phone.trim() }
              : { type: 'GUEST' },
        lines: cart.map((l) => ({
          kind: l.kind,
          serviceId: l.serviceId,
          productId: l.productId,
          packageId: l.packageId,
          holdingId: l.holdingId,
          use: l.use,
          name: l.kind === 'ITEM' && !l.productId ? l.name : undefined,
          qty: l.qty,
          unitPrice: l.unitPrice,
          discount: l.use === 'SESSION' ? 0 : Math.min(l.discount, l.qty * l.unitPrice),
          staffId: l.kind === 'SERVICE' ? l.staffId : undefined,
        })),
        offerId: offer?.id,
        pointsToUse: pointsPart ? useN : 0,
        tip: toInt(tip),
        payments: payments
          .filter((p) => toInt(p.amount) > 0)
          .map((p) => ({ mode: p.mode, amount: toInt(p.amount) })),
      });
      if (!res.ok) return setError(res.error);
      setDone({
        billNo: res.billNo,
        receiptCode: res.receiptCode,
        total: res.total + toInt(tip),
        paid: res.paid,
        balance: res.balance,
        pointsEarned: res.pointsEarned,
        phone:
          customer.type === 'EXISTING'
            ? customer.phone
            : customer.type === 'NEW'
              ? customer.phone || null
              : (visit?.phone ?? null),
      });
      router.refresh();
    });
  };

  if (done) return <DoneScreen done={done} salonName={data.salon.name} onNew={() => reset()} />;

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr),420px]">
      <div className="min-w-0 space-y-6">
        {/* Mode */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {MODE_TILES.map((t) => {
            const soon = t.value === 'BOOK';
            const on = t.value === mode;
            const count = t.value === 'SETTLE' ? data.toSettle.length : 0;
            return (
              <button
                key={t.value}
                type="button"
                disabled={soon}
                onClick={() => !soon && switchMode(t.value as PosMode)}
                aria-pressed={on}
                className={cn(
                  'relative flex flex-col items-start rounded-2xl border p-4 text-left transition-colors',
                  on
                    ? 'border-primary bg-primary text-primary-foreground shadow-card'
                    : 'border-border bg-card text-foreground hover:border-primary',
                  soon && 'cursor-not-allowed opacity-50 hover:border-border'
                )}
              >
                <Icon name={t.icon} size={22} />
                <span className="mt-2 text-sm font-bold">{t.label}</span>
                <span className={cn('text-xs', on ? 'text-white/80' : 'text-muted-foreground')}>
                  {t.text}
                </span>
                {count > 0 && (
                  <span
                    className={cn(
                      'absolute right-3 top-3 rounded-full px-2 py-0.5 text-xs font-bold',
                      on ? 'bg-white text-primary-dark' : 'bg-warning-soft text-warning-foreground'
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {mode === 'SETTLE' ? (
          <VisitPicker
            visits={data.toSettle}
            staff={data.staff}
            picked={visit}
            onPick={pickVisit}
          />
        ) : (
          <CustomerPicker customer={customer} onChange={setCustomer} />
        )}

        {wallet.length > 0 && <WalletCard wallet={wallet} />}

        <Catalog
          data={data}
          mode={mode}
          gstRate={gstRate}
          defaultStaff={defaultStaff}
          setDefaultStaff={setDefaultStaff}
          onService={addService}
          onProduct={addProduct}
          onPlan={addPlan}
          canHold={!!clientPhone}
          inCart={cart}
          onItem={addItem}
          disabled={mode === 'SETTLE' && !visit}
        />
      </div>

      {/* Cart */}
      <aside className="xl:sticky xl:top-24 xl:self-start">
        <div className="rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-bold text-foreground">
              Cart <span className="text-muted-foreground">({cart.length})</span>
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setPayments([]);
                }}
                className="text-sm font-semibold text-danger-foreground hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <div className="max-h-[46vh] space-y-3 overflow-y-auto p-4">
            {cart.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                {mode === 'SETTLE' && !visit
                  ? 'Pick a visit to load its services.'
                  : 'Empty cart. Tap a service or add an item.'}
              </p>
            ) : (
              cart.map((l) => (
                <CartRow
                  key={l.key}
                  line={l}
                  discount={lineDiscount(l, wallet)}
                  benefits={benefitsFor(l, wallet, cart)}
                  plan={l.packageId ? data.plans.find((p) => p.id === l.packageId) : undefined}
                  staff={data.staff}
                  gstRate={gstRate}
                  onChange={(patch) => {
                    updateLine(l.key, patch);
                    if (patch.staffId !== undefined) setDefaultStaff(patch.staffId);
                  }}
                  onRemove={() => setCart((c) => c.filter((x) => x.key !== l.key))}
                />
              ))
            )}
          </div>

          {data.offers.length > 0 && cart.length > 0 && (
            <OfferBox
              offers={data.offers}
              offer={offer}
              amount={offerSplit?.total ?? 0}
              reason={offerSplit?.reason ?? null}
              onChange={(id) => {
                setOfferId(id);
                setPayments([]);
              }}
            />
          )}

          {data.loyalty.enabled && points !== null && cart.length > 0 && (
            <PointsBox
              balance={points}
              max={redeemLimit(data.loyalty, points, billNet).max}
              minRedeem={data.loyalty.minRedeem}
              value={pointsUse}
              issue={pointsIssue}
              onChange={(v) => {
                setPointsUse(v);
                setPayments([]);
              }}
            />
          )}

          <dl className="space-y-1.5 border-t border-border px-5 py-4 text-sm">
            <Row label="Subtotal" value={inr(totals.subtotal)} />
            {totals.discount - (offerSplit?.total ?? 0) - (pointsPart ? useN : 0) > 0 && (
              <Row
                label="Discount"
                value={`−${inr(totals.discount - (offerSplit?.total ?? 0) - (pointsPart ? useN : 0))}`}
              />
            )}
            {offer && (offerSplit?.total ?? 0) > 0 && (
              <Row
                label={`Offer ${offer.code ?? offer.name}`}
                value={`−${inr(offerSplit!.total)}`}
              />
            )}
            {pointsPart && <Row label={`Points (${useN})`} value={`−${inr(useN)}`} />}
            {gstRate > 0 && <Row label={`Includes GST ${gstRate}%`} value={inr(totals.tax)} />}
            <div className="flex items-center justify-between gap-2 pt-1">
              <dt className="text-muted-foreground">Tip</dt>
              <dd className="flex items-center gap-1.5">
                {TIP_PRESETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTip(String(t))}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums',
                      toInt(tip) === t
                        ? 'border-primary bg-primary-soft text-primary-dark'
                        : 'border-border hover:border-primary'
                    )}
                  >
                    {t}
                  </button>
                ))}
                <MoneyInput value={tip} onChange={setTip} label="Tip" className="w-20" />
              </dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 text-base">
              <dt className="font-bold text-foreground">Total</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums text-foreground">
                {inr(totals.due)}
              </dd>
            </div>
            {willEarn > 0 && (
              <p className="flex items-center justify-end gap-1 text-xs font-semibold text-primary-dark">
                <Icon name="SparklesIcon" size={14} /> Earns {willEarn.toLocaleString('en-IN')}{' '}
                points
              </p>
            )}
          </dl>

          <div className="border-t border-border px-5 py-4">
            <h3 className="text-sm font-bold text-foreground">Take payment</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {PAY_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  disabled={!cart.length}
                  onClick={() => addPayment(m.value)}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-bold transition-colors disabled:opacity-40',
                    m.value === 'CASH' &&
                      'bg-success-soft text-success-foreground hover:bg-success hover:text-white',
                    m.value === 'UPI' &&
                      'bg-primary-soft text-primary-dark hover:bg-primary hover:text-white',
                    m.value === 'CARD' &&
                      'bg-muted text-foreground hover:bg-foreground hover:text-background'
                  )}
                >
                  <Icon name={m.icon} size={20} />
                  {m.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Each tap adds a payment for what is left. Change the amount to split, e.g. half cash,
              half UPI. Leave a balance to collect later.
            </p>

            {payments.length > 0 && (
              <ul className="mt-3 space-y-2">
                {payments.map((p) => (
                  <li key={p.key} className="flex items-center gap-2">
                    <select
                      value={p.mode}
                      onChange={(e) =>
                        setPayments((ps) =>
                          ps.map((x) =>
                            x.key === p.key ? { ...x, mode: e.target.value as PayMode } : x
                          )
                        )
                      }
                      className="h-10 rounded-xl border border-border bg-card px-2 text-sm font-semibold"
                      aria-label="Payment mode"
                    >
                      {PAY_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <MoneyInput
                      value={p.amount}
                      label="Amount"
                      className="flex-1"
                      onChange={(v) =>
                        setPayments((ps) =>
                          ps.map((x) => (x.key === p.key ? { ...x, amount: v } : x))
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setPayments((ps) => ps.filter((x) => x.key !== p.key))}
                      className="rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger-foreground"
                      aria-label="Remove payment"
                    >
                      <Icon name="XMarkIcon" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <UpiQr payments={payments} upiId={data.salon.upiId} salonName={data.salon.name} />

            <dl className="mt-4 space-y-1 text-sm">
              <Row label="Paid" value={inr(paid)} />
              <div className="flex justify-between font-bold">
                <dt>{balance < 0 ? 'Paid too much' : 'Balance to collect'}</dt>
                <dd
                  className={cn(
                    'tabular-nums',
                    balance === 0 ? 'text-success-foreground' : 'text-warning-foreground'
                  )}
                >
                  {inr(Math.abs(balance))}
                </dd>
              </div>
            </dl>

            {error && (
              <p
                className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger-foreground"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={checkout}
              disabled={pending || readOnly || !cart.length || balance < 0}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              <Icon name="CheckCircleIcon" size={18} />
              {pending
                ? 'Saving…'
                : balance === 0
                  ? `Checkout ${inr(totals.due)}`
                  : `Save bill · ${inr(balance)} due`}
            </button>
            {readOnly && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                View-only: billing is turned off.
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

// ---- left column ---------------------------------------------------------------------

function CustomerPicker({
  customer,
  onChange,
}: {
  customer: Customer;
  onChange: (c: Customer) => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setSearching(true);
      try {
        setHits(await searchCustomersAction(q));
      } finally {
        setSearching(false);
      }
    }, 250);
  }, [q]);

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-bold text-foreground">Customer</h2>

      {customer.type === 'EXISTING' ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-primary-soft/50 px-4 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">
            {customer.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground">{customer.name}</p>
            <p className="text-xs tabular-nums text-muted-foreground">{customer.phone}</p>
          </div>
          <button
            type="button"
            onClick={() => onChange({ type: 'GUEST' })}
            className="text-sm font-semibold text-primary hover:text-primary-dark"
          >
            Change
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-2 md:grid-cols-[1fr,auto,auto]">
            <div className="relative">
              <Icon
                name="MagnifyingGlassIcon"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search customer by name or phone"
                aria-label="Search customer"
                className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
              />
              {q.trim().length >= 2 && (
                <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                  {searching && !hits.length && (
                    <li className="px-4 py-3 text-sm text-muted-foreground">Searching…</li>
                  )}
                  {!searching && !hits.length && (
                    <li className="px-4 py-3 text-sm text-muted-foreground">
                      No match. Use “New customer”.
                    </li>
                  )}
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange({ type: 'EXISTING', id: h.id, name: h.name, phone: h.phone });
                          setQ('');
                        }}
                        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted"
                      >
                        <span>
                          <span className="font-semibold text-foreground">{h.name}</span>
                          <span className="ml-2 tabular-nums text-muted-foreground">{h.phone}</span>
                        </span>
                        {h.blocked ? (
                          <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger-foreground">
                            Blocked
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">{h.visits} visits</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => onChange({ type: 'NEW', name: '', phone: '' })}
              aria-pressed={customer.type === 'NEW'}
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-sm font-semibold',
                customer.type === 'NEW'
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-primary/50 text-primary hover:bg-primary-soft/50'
              )}
            >
              <Icon name="UserPlusIcon" size={18} /> New customer
            </button>
            <button
              type="button"
              onClick={() => onChange({ type: 'GUEST' })}
              aria-pressed={customer.type === 'GUEST'}
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold',
                customer.type === 'GUEST'
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-border text-foreground hover:border-primary'
              )}
            >
              <Icon name="UserIcon" size={18} /> Guest
            </button>
          </div>
          {customer.type === 'NEW' && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input
                value={customer.name}
                onChange={(e) => onChange({ ...customer, name: e.target.value.slice(0, 60) })}
                placeholder="Name"
                aria-label="Customer name"
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
              />
              <input
                value={customer.phone}
                onChange={(e) => onChange({ ...customer, phone: e.target.value.slice(0, 16) })}
                placeholder="Mobile number (for the receipt)"
                inputMode="tel"
                aria-label="Customer mobile number"
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm tabular-nums focus:border-primary focus:outline-none"
              />
            </div>
          )}
          {customer.type === 'GUEST' && (
            <p className="mt-2 text-xs text-muted-foreground">
              Billing as a guest. Add the customer to send a WhatsApp receipt and keep their
              history.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function VisitPicker({
  visits,
  staff,
  picked,
  onPick,
}: {
  visits: PosVisit[];
  staff: PosData['staff'];
  picked: PosVisit | null;
  onPick: (v: PosVisit) => void;
}) {
  const nameOf = (id: string | null) => staff.find((s) => s.userId === id)?.name ?? null;
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-bold text-foreground">Visits waiting for payment</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Customers in the chair or finished in the last 3 days, not billed yet.
      </p>
      {visits.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nothing to settle. Everyone has paid.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 md:grid-cols-2">
          {visits.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onPick(v)}
                aria-pressed={picked?.id === v.id}
                className={cn(
                  'w-full rounded-xl border p-3.5 text-left transition-colors',
                  picked?.id === v.id
                    ? 'border-primary bg-primary-soft/50'
                    : 'border-border hover:border-primary'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {v.token ? `#${v.token} · ` : ''}
                    {v.customerName}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-bold',
                      v.status === 'IN_SERVICE'
                        ? 'bg-warning-soft text-warning-foreground'
                        : 'bg-success-soft text-success-foreground'
                    )}
                  >
                    {v.status === 'IN_SERVICE' ? 'In chair' : 'Done'}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {v.lines.map((l) => l.name).join(', ') || 'No services'}
                  {nameOf(v.staffId) && ` · ${nameOf(v.staffId)}`}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Catalog({
  data,
  mode,
  gstRate,
  defaultStaff,
  setDefaultStaff,
  onService,
  onProduct,
  onPlan,
  canHold,
  inCart,
  onItem,
  disabled,
}: {
  data: PosData;
  mode: PosMode;
  gstRate: number;
  defaultStaff: string | null;
  setDefaultStaff: (id: string | null) => void;
  onService: (id: string) => void;
  onProduct: (id: string) => void;
  onPlan: (id: string) => void;
  canHold: boolean;
  inCart: CartLine[];
  onItem: (name: string, price: number, qty: number) => void;
  disabled: boolean;
}) {
  type Tab = 'services' | 'products' | 'item' | 'packages' | 'memberships';
  const sellTab: Tab = data.products.length ? 'products' : 'item';
  const [tab, setTab] = useState<Tab>(mode === 'SELL' ? sellTab : 'services');
  const [q, setQ] = useState('');
  const [pq, setPq] = useState('');
  const [category, setCategory] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemQty, setItemQty] = useState('1');

  useEffect(() => setTab(mode === 'SELL' ? sellTab : 'services'), [mode, sellTab]);

  const categories = useMemo(
    // Already in the salon's own category order.
    () => [...new Set(data.services.map((s) => s.category))],
    [data.services]
  );
  const shown = data.services.filter(
    (s) =>
      (!category || s.category === category) &&
      (!q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()))
  );

  const tabs: {
    value: Tab | 'soon';
    label: string;
    icon: string;
    soon?: boolean;
    off?: boolean;
  }[] = [
    { value: 'services', label: 'Services', icon: 'ScissorsIcon', off: mode === 'SELL' },
    { value: 'products', label: 'Products', icon: 'ShoppingBagIcon' },
    { value: 'packages', label: 'Packages', icon: 'CubeIcon' },
    { value: 'memberships', label: 'Memberships', icon: 'IdentificationIcon' },
    { value: 'item', label: 'Other item', icon: 'PlusCircleIcon' },
  ];

  return (
    <section
      className={cn('rounded-2xl border border-border bg-card p-5', disabled && 'opacity-50')}
    >
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.label}
            type="button"
            disabled={t.soon || t.off || disabled}
            onClick={() => t.value !== 'soon' && setTab(t.value)}
            aria-pressed={tab === t.value}
            title={
              t.soon ? 'Coming soon' : t.off ? 'Counter sales are for products only' : undefined
            }
            className={cn(
              'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed',
              tab === t.value
                ? 'border-primary bg-primary-soft text-primary-dark'
                : 'border-border text-foreground hover:border-primary',
              (t.soon || t.off) && 'opacity-50 hover:border-border'
            )}
          >
            <Icon name={t.icon} size={16} />
            {t.label}
            {t.soon && (
              <span className="rounded bg-muted px-1 text-[10px] uppercase text-muted-foreground">
                Soon
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'services' && mode !== 'SELL' ? (
        <>
          <div className="mt-4 grid gap-2 md:grid-cols-[1fr,200px,200px]">
            <div className="relative">
              <Icon
                name="MagnifyingGlassIcon"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search services"
                aria-label="Search services"
                disabled={disabled}
                className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={disabled}
              aria-label="Category"
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={defaultStaff ?? ''}
              onChange={(e) => setDefaultStaff(e.target.value || null)}
              disabled={disabled}
              aria-label="Stylist for new services"
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
            >
              <option value="">Stylist: not set</option>
              {data.staff.map((s) => (
                <option key={s.userId} value={s.userId}>
                  Stylist: {s.name}
                </option>
              ))}
            </select>
          </div>
          {data.services.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Your menu is empty. Add services under Catalog → Services.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {shown.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onService(s.id)}
                  className="group rounded-xl border border-border bg-background p-3.5 text-left transition-colors hover:border-primary hover:bg-primary-soft/30"
                >
                  <div className="flex items-start gap-3">
                    {s.photoId && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/uploads/${s.photoId}`}
                        alt=""
                        className="h-11 w-11 flex-shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <p className="min-w-0 flex-1 font-semibold leading-snug text-foreground">
                      {s.name}
                    </p>
                    <Icon
                      name="PlusCircleIcon"
                      size={20}
                      className="flex-shrink-0 text-muted-foreground group-hover:text-primary"
                    />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <span className="font-bold text-foreground">{inr(s.price)}</span>
                    {s.mrp && s.mrp > s.price ? (
                      <>
                        {' '}
                        <s>{inr(s.mrp)}</s>
                      </>
                    ) : null}{' '}
                    · {s.durationMin} min
                    {gstRate > 0 && ` · GST ${gstRate}%`}
                  </p>
                </button>
              ))}
              {shown.length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
                  No service matches.
                </p>
              )}
            </div>
          )}
        </>
      ) : tab === 'packages' || tab === 'memberships' ? (
        <PlanGrid
          kind={tab === 'packages' ? 'PACKAGE' : 'MEMBERSHIP'}
          plans={data.plans}
          inCart={inCart}
          canHold={canHold}
          disabled={disabled}
          onPick={onPlan}
        />
      ) : tab === 'products' ? (
        <ProductGrid
          products={data.products}
          q={pq}
          setQ={setPq}
          inCart={inCart}
          gstRate={gstRate}
          disabled={disabled}
          onPick={onProduct}
        />
      ) : (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[1fr,140px,90px,auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const price = toInt(itemPrice);
            const qty = Math.min(99, Math.max(1, toInt(itemQty)));
            if (!itemName.trim()) return;
            onItem(itemName.trim().slice(0, 80), price, qty);
            setItemName('');
            setItemPrice('');
            setItemQty('1');
          }}
        >
          <input
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Item name, e.g. Hair serum 100 ml"
            aria-label="Item name"
            disabled={disabled}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none"
          />
          <MoneyInput value={itemPrice} onChange={setItemPrice} label="Price" placeholder="Price" />
          <input
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value.replace(/\D/g, '').slice(0, 2))}
            inputMode="numeric"
            aria-label="Quantity"
            disabled={disabled}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm tabular-nums focus:border-primary focus:outline-none"
          />
          <button
            disabled={disabled || !itemName.trim()}
            className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary-dark disabled:opacity-50"
          >
            Add
          </button>
          <p className="text-xs text-muted-foreground sm:col-span-4">
            For anything not on your product list or menu. Stock isn’t tracked for these.
          </p>
        </form>
      )}
    </section>
  );
}

function ProductGrid({
  products,
  q,
  setQ,
  inCart,
  gstRate,
  disabled,
  onPick,
}: {
  products: PosData['products'];
  q: string;
  setQ: (v: string) => void;
  inCart: CartLine[];
  gstRate: number;
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  const rules = useContext(PosRules);
  const term = q.trim().toLowerCase();
  const shown = products.filter(
    (p) =>
      !term ||
      p.name.toLowerCase().includes(term) ||
      (p.brand ?? '').toLowerCase().includes(term) ||
      (p.category ?? '').toLowerCase().includes(term)
  );
  if (!products.length)
    return (
      <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        No products to sell yet.{' '}
        {rules.ownerLinks ? (
          <>
            Add them under{' '}
            <a
              href="/partner/dashboard/products"
              className="font-semibold text-primary hover:underline"
            >
              Catalog → Products
            </a>
            , or use “Other item”.
          </>
        ) : (
          'Use “Other item”, or ask the owner to add products.'
        )}
      </p>
    );
  return (
    <>
      <div className="relative mt-4">
        <Icon
          name="MagnifyingGlassIcon"
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products, brands or categories"
          aria-label="Search products"
          disabled={disabled}
          className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
        />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {shown.map((p) => {
          const taken = inCart.find((l) => l.productId === p.id)?.qty ?? 0;
          const left = p.stock - taken;
          const st = stockState(p.stock, p.reorderLevel);
          const off = p.mrp && p.mrp > p.price ? Math.round(((p.mrp - p.price) * 100) / p.mrp) : 0;
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled || left < 1}
              onClick={() => onPick(p.id)}
              className="group rounded-xl border border-border bg-background p-3.5 text-left transition-colors hover:border-primary hover:bg-primary-soft/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-background"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug text-foreground">{p.name}</p>
                  {p.brand && <p className="text-xs text-muted-foreground">{p.brand}</p>}
                </div>
                <Icon
                  name="PlusCircleIcon"
                  size={20}
                  className="flex-shrink-0 text-muted-foreground group-hover:text-primary"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-bold text-foreground">{inr(p.price)}</span>
                {off > 0 && (
                  <>
                    {' '}
                    <s>{inr(p.mrp!)}</s>{' '}
                    <span className="font-semibold text-success-foreground">{off}% off</span>
                  </>
                )}
                {gstRate > 0 && ` · GST ${gstRate}%`}
              </p>
              <p
                className={cn(
                  'mt-1 text-xs font-semibold',
                  left < 1 || st === 'out'
                    ? 'text-danger-foreground'
                    : st === 'low'
                      ? 'text-warning-foreground'
                      : 'text-muted-foreground'
                )}
              >
                {p.stock < 1
                  ? 'Out of stock'
                  : left < 1
                    ? 'All in the cart'
                    : `${qtyUnit(left, p.unit)} in stock${taken ? ` (${taken} in cart)` : ''}`}
              </p>
            </button>
          );
        })}
        {shown.length === 0 && (
          <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
            No product matches.
          </p>
        )}
      </div>
    </>
  );
}

function PlanGrid({
  kind,
  plans,
  inCart,
  canHold,
  disabled,
  onPick,
}: {
  kind: PlanKind;
  plans: PosPlan[];
  inCart: CartLine[];
  canHold: boolean;
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  const rules = useContext(PosRules);
  const shown = plans.filter((p) => p.kind === kind);
  const word = kind === 'PACKAGE' ? 'packages' : 'memberships';
  if (!shown.length)
    return (
      <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        {!rules.pro ? (
          <>
            Selling {word} is part of Pro. Sessions and member discounts your clients already have
            still work when you bill them.
          </>
        ) : (
          <>No {word} yet. </>
        )}
        {!rules.pro ? null : rules.ownerLinks ? (
          <>
            Create them under{' '}
            <a
              href={`/partner/dashboard/${word}`}
              className="font-semibold text-primary hover:underline"
            >
              Catalog → {kind === 'PACKAGE' ? 'Packages' : 'Memberships'}
            </a>
            .
          </>
        ) : (
          'The owner can add them.'
        )}
      </p>
    );
  return (
    <>
      {!canHold && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning-foreground">
          <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
          Pick the client first (or add their mobile number): a{' '}
          {kind === 'PACKAGE' ? 'package' : 'membership'} belongs to someone.
        </p>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {shown.map((p) => {
          const worth = p.items.reduce((a, i) => a + i.sessions * i.price, 0);
          const save = savingPct(p.price, worth);
          const added = inCart.some((l) => l.packageId === p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled || added || !canHold}
              onClick={() => onPick(p.id)}
              className="group rounded-xl border border-border bg-background p-3.5 text-left transition-colors hover:border-primary hover:bg-primary-soft/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-background"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold leading-snug text-foreground">{p.name}</p>
                <Icon
                  name={added ? 'CheckCircleIcon' : 'PlusCircleIcon'}
                  size={20}
                  className="flex-shrink-0 text-muted-foreground group-hover:text-primary"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-bold text-foreground">{inr(p.price)}</span>
                {save > 0 && (
                  <>
                    {' '}
                    <s>{inr(worth)}</s>{' '}
                    <span className="font-semibold text-success-foreground">save {save}%</span>
                  </>
                )}{' '}
                · {validityLabel(p.validityDays)}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {[
                  ...p.items.map((i) => `${i.sessions}× ${i.name}`),
                  p.serviceDiscountPct ? `${p.serviceDiscountPct}% off services` : '',
                  p.productDiscountPct ? `${p.productDiscountPct}% off products` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The client's live packages and memberships, shown above the menu. */
function WalletCard({ wallet }: { wallet: Holding[] }) {
  return (
    <section className="rounded-2xl border border-success/40 bg-success-soft/30 p-5">
      <h2 className="flex items-center gap-2 font-bold text-foreground">
        <Icon name="WalletIcon" size={18} className="text-success-foreground" />
        Client’s packages and memberships
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Sessions and member discounts are applied to the cart. Change it on each line.
      </p>
      <ul className="mt-3 grid gap-2 md:grid-cols-2">
        {wallet.map((h) => {
          const days = daysLeft(h.expiresAt);
          return (
            <li key={h.id} className="rounded-xl border border-border bg-card p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{h.name}</span>
                <span
                  className={cn(
                    'text-xs',
                    days !== null && days <= 7
                      ? 'font-bold text-warning-foreground'
                      : 'text-muted-foreground'
                  )}
                >
                  {days === null ? 'No expiry' : days <= 1 ? 'Ends today' : `${days} days left`}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {[
                  ...h.items.map((i) => `${i.name} ${i.sessions - i.used}/${i.sessions} left`),
                  h.serviceDiscountPct ? `${h.serviceDiscountPct}% off services` : '',
                  h.productDiscountPct ? `${h.productDiscountPct}% off products` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Pay part of the bill with the client's loyalty points (1 point = ₹1). */
function PointsBox({
  balance,
  max,
  minRedeem,
  value,
  issue,
  onChange,
}: {
  balance: number;
  max: number;
  minRedeem: number;
  value: string;
  issue: string | null;
  onChange: (v: string) => void;
}) {
  const usable = balance >= minRedeem && max >= minRedeem;
  return (
    <div className="border-t border-border px-5 py-3">
      <div className="flex items-center gap-3">
        <Icon name="SparklesIcon" size={20} className="flex-shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-foreground">
            {balance.toLocaleString('en-IN')} loyalty points
          </p>
          <p className="text-xs text-muted-foreground">
            {usable
              ? `Worth ${inr(balance)}. Up to ${max.toLocaleString('en-IN')} on this bill.`
              : balance < minRedeem
                ? `Usable from ${minRedeem.toLocaleString('en-IN')} points.`
                : 'This bill is too small to use points on.'}
          </p>
        </div>
        {usable && (
          <>
            <input
              value={value}
              onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              placeholder="0"
              aria-label="Points to use"
              className="h-10 w-20 rounded-xl border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onChange(value === String(max) ? '' : String(max))}
              className="h-10 rounded-full border border-border px-3 text-xs font-bold text-foreground hover:bg-muted"
            >
              {value === String(max) ? 'Clear' : 'Max'}
            </button>
          </>
        )}
      </div>
      {issue && <p className="mt-1.5 text-xs font-medium text-warning-foreground">{issue}</p>}
    </div>
  );
}

/** Apply one offer to the bill: type its code or pick it from today's live offers. */
function OfferBox({
  offers,
  offer,
  amount,
  reason,
  onChange,
}: {
  offers: PosOffer[];
  offer: PosOffer | null;
  amount: number;
  reason: string | null;
  onChange: (id: string | null) => void;
}) {
  const [code, setCode] = useState('');
  const [miss, setMiss] = useState('');
  const apply = () => {
    const c = cleanCode(code);
    const hit = offers.find((o) => o.code === c);
    if (!hit) return setMiss(c ? `No live offer with the code ${c}.` : 'Type a code.');
    setMiss('');
    setCode('');
    onChange(hit.id);
  };
  if (offer)
    return (
      <div className="border-t border-border px-5 py-3">
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-success bg-success-soft/40 px-3 py-2">
          <Icon name="TicketIcon" size={20} className="flex-shrink-0 text-success-foreground" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold text-foreground">
              {offer.name}
              {offer.code && <span className="ml-1.5 font-mono text-xs">{offer.code}</span>}
            </p>
            <p className="text-xs text-muted-foreground">
              {offerHeadline(offer)}
              {amount > 0 && <> · saves {inr(amount)}</>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-sm font-semibold text-danger-foreground hover:underline"
          >
            Remove
          </button>
        </div>
        {reason && <p className="mt-1.5 text-xs font-medium text-warning-foreground">{reason}</p>}
        {(offer.perClientLimit !== null || offer.newClientsOnly) && !reason && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            {offer.newClientsOnly
              ? 'For new clients only'
              : `Up to ${offer.perClientLimit} per client`}
            . Checked when you save.
          </p>
        )}
      </div>
    );
  return (
    <div className="border-t border-border px-5 py-3">
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(cleanCode(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              apply();
            }
          }}
          placeholder="Promo code"
          aria-label="Promo code"
          className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-sm uppercase focus:border-primary focus:outline-none"
        />
        <button
          type="button"
          onClick={apply}
          className="h-10 rounded-full border border-border px-4 text-sm font-bold text-foreground hover:bg-muted"
        >
          Apply
        </button>
      </div>
      <select
        value=""
        onChange={(e) => {
          setMiss('');
          if (e.target.value) onChange(e.target.value);
        }}
        aria-label="Pick an offer"
        className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-2 text-sm text-muted-foreground"
      >
        <option value="">Or pick an offer ({offers.length} live)</option>
        {offers.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name} · {offerHeadline(o)}
            {o.code ? ` · ${o.code}` : ''}
          </option>
        ))}
      </select>
      {miss && <p className="mt-1.5 text-xs font-medium text-danger-foreground">{miss}</p>}
    </div>
  );
}

// ---- cart pieces ---------------------------------------------------------------------

function CartRow({
  line,
  discount,
  benefits,
  plan,
  staff,
  gstRate,
  onChange,
  onRemove,
}: {
  line: CartLine;
  /** What the line really gets off, member discount or prepaid session included. */
  discount: number;
  benefits: Benefit[];
  plan?: PosPlan;
  staff: PosData['staff'];
  gstRate: number;
  onChange: (patch: Partial<CartLine>) => void;
  onRemove: () => void;
}) {
  const rules = useContext(PosRules);
  // Typed-in items (not from the product list) can always be priced.
  const locked = rules.lockPrices && !(line.kind === 'ITEM' && !line.productId);
  const gross = line.qty * line.unitPrice;
  const total = gross - discount;
  const session = line.use === 'SESSION';
  const chosen = benefits.find((b) => b.holdingId === line.holdingId && b.use === line.use);
  // A prepaid service can't take more sessions than the package has left.
  const cap = session ? (chosen?.left ?? line.qty) : line.maxQty;
  return (
    <div
      className={cn(
        'rounded-xl border-l-4 bg-muted/50 p-3',
        line.kind === 'SERVICE'
          ? 'border-primary'
          : line.kind === 'PACKAGE'
            ? 'border-success'
            : 'border-chart-2'
      )}
    >
      <div className="flex items-start gap-2">
        <span
          className={cn(
            'mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase',
            line.kind === 'SERVICE'
              ? 'bg-primary-soft text-primary-dark'
              : line.kind === 'PACKAGE'
                ? 'bg-success-soft text-success-foreground'
                : 'bg-warning-soft text-warning-foreground'
          )}
        >
          {line.kind === 'SERVICE'
            ? 'Service'
            : line.kind === 'PACKAGE'
              ? line.planKind === 'MEMBERSHIP'
                ? 'Membership'
                : 'Package'
              : line.productId
                ? 'Product'
                : 'Item'}
        </span>
        <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground">
          {line.name}
        </p>
        <p className="font-bold tabular-nums text-foreground">{inr(total)}</p>
        <button
          type="button"
          onClick={onRemove}
          className="-mr-1 rounded p-1 text-muted-foreground hover:text-danger-foreground"
          aria-label={`Remove ${line.name}`}
        >
          <Icon name="TrashIcon" size={16} />
        </button>
      </div>
      {plan && (
        <p className="mt-1 text-xs text-muted-foreground">
          {[
            ...plan.items.map((i) => `${i.sessions}× ${i.name}`),
            plan.serviceDiscountPct ? `${plan.serviceDiscountPct}% off services` : '',
            plan.productDiscountPct ? `${plan.productDiscountPct}% off products` : '',
            validityLabel(plan.validityDays),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      <div
        className={cn(
          'mt-2 grid gap-2',
          line.kind === 'PACKAGE' ? 'grid-cols-2' : 'grid-cols-[auto,1fr,1fr]'
        )}
      >
        {line.kind !== 'PACKAGE' && (
          <div className="flex h-9 items-center rounded-lg border border-border bg-card">
            <button
              type="button"
              onClick={() => onChange({ qty: Math.max(1, line.qty - 1) })}
              className="px-2 text-muted-foreground hover:text-foreground"
              aria-label="Less"
            >
              <Icon name="MinusIcon" size={14} />
            </button>
            <span className="w-6 text-center text-sm font-semibold tabular-nums">{line.qty}</span>
            <button
              type="button"
              onClick={() => onChange({ qty: Math.min(cap ?? 99, 99, line.qty + 1) })}
              disabled={cap !== undefined && line.qty >= cap}
              className="px-2 text-muted-foreground hover:text-foreground disabled:opacity-30"
              aria-label="More"
            >
              <Icon name="PlusIcon" size={14} />
            </button>
          </div>
        )}
        {locked ? (
          <p
            className="flex h-9 items-center rounded-lg bg-card px-2 text-sm font-semibold text-foreground"
            title="Menu price"
          >
            {inr(line.unitPrice)}
          </p>
        ) : (
          <LabeledMoney
            label="Price"
            value={String(line.unitPrice)}
            onChange={(v) => onChange({ unitPrice: toInt(v) })}
          />
        )}
        {session ? (
          <p className="flex h-9 items-center justify-center rounded-lg bg-success-soft px-2 text-xs font-bold text-success-foreground">
            Prepaid
          </p>
        ) : rules.lockPrices ? (
          <p
            className="flex h-9 items-center justify-center rounded-lg px-2 text-xs text-muted-foreground"
            title="Only the owner can give a discount"
          >
            {discount ? `−${inr(discount)}` : 'No disc'}
          </p>
        ) : (
          <LabeledMoney
            label="Disc"
            value={discount ? String(discount) : ''}
            onChange={(v) => onChange({ discount: Math.min(toInt(v), gross) })}
          />
        )}
      </div>
      {benefits.length > 0 && (
        <select
          value={chosen ? `${chosen.use}:${chosen.holdingId}` : ''}
          onChange={(e) => {
            const [use, holdingId] = e.target.value.split(':');
            onChange(
              holdingId
                ? { use: use as BenefitUse, holdingId, discount: 0 }
                : { use: undefined, holdingId: undefined }
            );
          }}
          aria-label="Pay with package or membership"
          className="mt-2 h-9 w-full rounded-lg border border-success/40 bg-success-soft/40 px-2 text-sm font-medium"
        >
          <option value="">Pay normally</option>
          {benefits.map((b) => (
            <option key={`${b.use}:${b.holdingId}`} value={`${b.use}:${b.holdingId}`}>
              {b.label}
            </option>
          ))}
        </select>
      )}
      {line.kind === 'SERVICE' && (
        <select
          value={line.staffId ?? ''}
          onChange={(e) => onChange({ staffId: e.target.value || null })}
          aria-label="Stylist"
          className="mt-2 h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"
        >
          <option value="">Stylist: not set</option>
          {staff.map((s) => (
            <option key={s.userId} value={s.userId}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      {session && chosen && (chosen.left ?? 0) < line.qty && (
        <p className="mt-1.5 text-xs font-medium text-danger-foreground">
          Only {Math.max(chosen.left ?? 0, 0)} session{chosen.left === 1 ? '' : 's'} left. Lower the
          quantity or pay normally.
        </p>
      )}
      {line.maxQty !== undefined && line.qty >= line.maxQty && (
        <p className="mt-1.5 text-xs font-medium text-warning-foreground">
          That’s all you have in stock ({line.maxQty}).
        </p>
      )}
      {gstRate > 0 && (
        <p className="mt-1.5 flex justify-between text-xs text-muted-foreground">
          <span>GST {gstRate}% included</span>
          <span className="tabular-nums">{inr(gstInside(total, gstRate))}</span>
        </p>
      )}
    </div>
  );
}

function LabeledMoney({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex h-9 items-center gap-1 rounded-lg border border-border bg-card px-2 focus-within:border-primary">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        placeholder="0"
        className="w-full min-w-0 bg-transparent text-right text-sm tabular-nums focus:outline-none"
      />
    </label>
  );
}

function MoneyInput({
  value,
  onChange,
  label,
  placeholder = '0',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={cn('relative block', className)}>
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        ₹
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-border bg-background pl-6 pr-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none sm:h-11"
      />
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/** QR for the first UPI payment line, with the amount filled in. */
function UpiQr({
  payments,
  upiId,
  salonName,
}: {
  payments: PayLine[];
  upiId: string | null;
  salonName: string;
}) {
  const upiLine = payments.find((p) => p.mode === 'UPI' && toInt(p.amount) > 0);
  const amount = upiLine ? toInt(upiLine.amount) : 0;
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!upiId || !amount) return setSvg(null);
    let alive = true;
    QRCode.toString(upiUrl(upiId, salonName, amount, 'Salon bill'), {
      type: 'svg',
      margin: 1,
      width: 168,
      color: { dark: '#171717', light: '#ffffff' },
    }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
    };
  }, [upiId, amount, salonName]);

  if (!upiLine) return null;
  if (!upiId)
    return (
      <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
        Add your UPI ID in Business profile to show a QR code here.
      </p>
    );
  return (
    <div className="mt-3 flex items-center gap-4 rounded-xl bg-muted p-3">
      {svg ? (
        <div
          className="h-[120px] w-[120px] flex-shrink-0 overflow-hidden rounded-lg bg-white p-1 [&>svg]:h-full [&>svg]:w-full"
          role="img"
          aria-label={`UPI QR code for ${inr(amount)}`}
          // SVG generated locally by the qrcode library from our own UPI link.
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="h-[120px] w-[120px] flex-shrink-0 animate-pulse rounded-lg bg-white" />
      )}
      <div className="text-sm">
        <p className="font-bold text-foreground">Scan to pay {inr(amount)}</p>
        <p className="mt-0.5 break-all text-xs text-muted-foreground">{upiId}</p>
      </div>
    </div>
  );
}

function DoneScreen({
  done,
  salonName,
  onNew,
}: {
  done: Done;
  salonName: string;
  onNew: () => void;
}) {
  const link =
    typeof window !== 'undefined' ? `${window.location.origin}/r/${done.receiptCode}` : '';
  const share = done.phone
    ? whatsappLink(
        done.phone,
        done.balance > 0
          ? `Thank you for visiting ${salonName}! Bill #${done.billNo}: ${inr(done.total)}, paid ${inr(done.paid)}, balance ${inr(done.balance)}. Receipt (rate your visit there): ${link}`
          : `Thank you for visiting ${salonName}! Bill #${done.billNo}: ${inr(done.total)} paid. Receipt (rate your visit there): ${link}`
      )
    : null;
  return (
    <div className="mx-auto mt-10 max-w-md rounded-3xl border border-border bg-card p-8 text-center">
      <span
        className={cn(
          'mx-auto flex h-16 w-16 items-center justify-center rounded-full',
          done.balance > 0
            ? 'bg-warning-soft text-warning-foreground'
            : 'bg-success-soft text-success-foreground'
        )}
      >
        <Icon name={done.balance > 0 ? 'ClockIcon' : 'CheckIcon'} size={32} />
      </span>
      <h2 className="mt-4 font-display text-2xl font-semibold text-foreground">
        Bill #{done.billNo} saved
      </h2>
      <p className="mt-1 text-muted-foreground">
        {inr(done.total)} · paid {inr(done.paid)}
        {done.balance > 0 && (
          <span className="font-bold text-warning-foreground"> · {inr(done.balance)} due</span>
        )}
      </p>
      {done.pointsEarned > 0 && (
        <p className="mt-1 text-sm font-semibold text-primary-dark">
          The client earned {done.pointsEarned.toLocaleString('en-IN')} loyalty points.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <a
          href={`/r/${done.receiptCode}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-bold text-foreground hover:bg-muted"
        >
          <Icon name="PrinterIcon" size={16} /> Receipt
        </a>
        {share && (
          <a
            href={share}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-bold text-foreground hover:bg-muted"
          >
            <Icon name="ChatBubbleOvalLeftEllipsisIcon" size={16} /> Send on WhatsApp
          </a>
        )}
        <button
          type="button"
          onClick={onNew}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary-dark"
        >
          <Icon name="PlusIcon" size={16} /> New sale
        </button>
      </div>
    </div>
  );
}
