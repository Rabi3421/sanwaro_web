import 'server-only';
import { z } from 'zod';
import { sql, takeTurns } from './db';
import { onReceipt } from './wa';
import { randomToken } from './crypto';
import { audit } from './audit';
import { normalizeIndianPhone } from './phone';
import { gstInside, splitAmount, type PosMode } from '@/lib/pos';
import { pointsEarned, redeemProblem, type LoyaltyRules } from '@/lib/loyalty';
import { getLoyaltyRules, lockPoints, recordSalePoints, rulesForPlan } from './loyalty';
import { getEntitlements, newWorkBlocked, proMessage } from './entitlements';
import { qtyUnit } from '@/lib/products';
import { memberDiscount } from '@/lib/packages';
import { splitOffer } from '@/lib/offers';
import { checkOffer, liveOffers, OfferError, type PosOffer } from './offers';

/**
 * Point of sale. One function, createSale, makes every bill: POS walk-ins, settling a visit
 * from the queue, and counter sales. All amounts are whole rupees and are recomputed here;
 * the browser's totals are never trusted.
 */

const TODAY = sql`(now() at time zone 'Asia/Kolkata')::date`;
const MODES = ['CASH', 'UPI', 'CARD'] as const;
export type PayMode = (typeof MODES)[number];

/**
 * Commission on one service line, before GST. Only stylists paid by commission (their % above
 * 0) earn it. The service's own setting wins over the stylist's %: a flat ₹ per service done,
 * or its own %. A commission is never more than the line earned.
 */
export function lineCommission(
  service: { commission_pct: number | null; commission_flat: number | null },
  staffPct: number,
  qty: number,
  net: number
) {
  if (staffPct <= 0 || net <= 0) return 0;
  if (service.commission_flat !== null) return Math.min(service.commission_flat * qty, net);
  const pct = service.commission_pct ?? staffPct;
  return Math.round((net * pct) / 100);
}

const lineInput = z.object({
  kind: z.enum(['SERVICE', 'ITEM', 'PACKAGE']),
  serviceId: z.string().uuid().optional(),
  /** An ITEM from the product list; its stock goes down. Without it, a typed-in item. */
  productId: z.string().uuid().optional(),
  /** A PACKAGE line sells this package or membership; the client gets a holding. */
  packageId: z.string().uuid().optional(),
  /** Pay for this line from one of the client's holdings: a session, or the member discount. */
  holdingId: z.string().uuid().optional(),
  use: z.enum(['SESSION', 'DISCOUNT']).optional(),
  name: z.string().trim().max(80).optional(),
  qty: z.number().int().min(1, 'Quantity must be at least 1').max(99),
  unitPrice: z.number({ message: 'Enter a price' }).int('Whole rupees only').min(0).max(200000),
  discount: z.number().int('Whole rupees only').min(0, 'Discount can’t be negative').default(0),
  /** undefined = the visit's stylist (when settling); null = nobody. */
  staffId: z.string().uuid().nullable().optional(),
});

const saleInput = z.object({
  mode: z.enum(['WALK_IN', 'SETTLE', 'SELL']),
  appointmentId: z.string().uuid().optional(),
  customer: z.discriminatedUnion('type', [
    z.object({ type: z.literal('EXISTING'), id: z.string().uuid() }),
    z.object({
      type: z.literal('NEW'),
      name: z.string().trim().max(60).default(''),
      phone: z.string().trim().max(20).default(''),
    }),
    z.object({ type: z.literal('GUEST') }),
  ]),
  lines: z.array(lineInput).min(1, 'Add something to the bill').max(30),
  /** One offer or promo code on the whole bill. */
  offerId: z.string().uuid().optional(),
  /** Loyalty points to spend on this bill (1 point = ₹1). */
  pointsToUse: z.number().int('Whole points only').min(0).max(1_000_000).default(0),
  tip: z.number().int('Whole rupees only').min(0).max(20000).default(0),
  payments: z
    .array(
      z.object({
        mode: z.enum(MODES),
        amount: z.number().int('Whole rupees only').min(1, 'A payment must be at least ₹1'),
      })
    )
    .max(6)
    .default([]),
});

export type SaleInput = z.input<typeof saleInput>;

export type SaleResult =
  | {
      ok: true;
      billId: string;
      billNo: number;
      total: number;
      paid: number;
      balance: number;
      receiptCode: string;
      pointsEarned: number;
    }
  | { ok: false; error: string };

class SaleError extends Error {}

/**
 * Front desk and stylists bill at the menu's prices: unless the owner allows it, they can't
 * change a price or type a discount. Plans, offers, promo codes and points still apply (the
 * server works those out). A visit is billed at the price it was booked at; typed-in items
 * (not from the product list) can have any price.
 */
async function teamPriceProblem(
  salonId: string,
  actorId: string,
  d: z.infer<typeof saleInput>
): Promise<string | null> {
  const [who] = await sql<{ role: string; allowed: boolean }[]>`
    select m.role::text as role, s.team_can_discount as allowed
    from salon_members m join salons s on s.id = m.salon_id
    where m.salon_id = ${salonId} and m.user_id = ${actorId} and m.removed_at is null`;
  if (!who || who.role === 'OWNER' || who.allowed) return null;

  for (const l of d.lines) {
    // A member discount is worked out on the server from the plan; anything typed is extra.
    if (l.use === 'DISCOUNT') l.discount = 0;
    else if (l.discount > 0)
      return 'Only the owner can give a discount. Use an offer or promo code instead.';
  }
  const ids = (k: 'serviceId' | 'productId' | 'packageId') =>
    [...new Set(d.lines.map((l) => l[k]).filter(Boolean))] as string[];
  const [services, products, plans, booked] = await Promise.all([
    sql<
      { id: string; price: number }[]
    >`select id, price from services where salon_id = ${salonId} and id = any(${ids('serviceId')}::uuid[])`,
    sql<
      { id: string; price: number }[]
    >`select id, price from products where salon_id = ${salonId} and id = any(${ids('productId')}::uuid[])`,
    sql<
      { id: string; price: number }[]
    >`select id, price from packages where salon_id = ${salonId} and id = any(${ids('packageId')}::uuid[])`,
    d.appointmentId
      ? sql<
          { id: string; price: number }[]
        >`select x.service_id as id, x.price from appointment_services x
          join appointments a on a.id = x.appointment_id
          where x.appointment_id = ${d.appointmentId} and a.salon_id = ${salonId}`
      : Promise.resolve([] as { id: string; price: number }[]),
  ]);
  const priceOf = (rows: { id: string; price: number }[], id?: string) =>
    rows.filter((r) => r.id === id).map((r) => r.price);
  for (const l of d.lines) {
    const allowed =
      l.kind === 'SERVICE'
        ? [...priceOf(services, l.serviceId), ...priceOf(booked, l.serviceId)]
        : l.kind === 'PACKAGE'
          ? priceOf(plans, l.packageId)
          : l.productId
            ? priceOf(products, l.productId)
            : null; // a typed-in item
    if (allowed && !allowed.includes(l.unitPrice))
      return `${l.name ?? 'This item'} is ₹${allowed[0] ?? '—'} on the menu. Only the owner can change prices.`;
  }
  return null;
}

export async function createSale(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<SaleResult> {
  const parsed = saleInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  // Once the plan has run out, only bookings already made can be billed.
  if (d.mode !== 'SETTLE') {
    const ended = await newWorkBlocked(salonId);
    if (ended) return ended;
  }

  if (d.mode === 'SELL' && d.lines.some((l) => l.kind === 'SERVICE'))
    return { ok: false, error: 'Counter sales are for products only. Use Walk-in for services.' };
  if (d.mode === 'WALK_IN' && !d.lines.some((l) => l.kind === 'SERVICE'))
    return {
      ok: false,
      error: 'Add at least one service, or use Sell only for products, packages and memberships.',
    };
  if (d.mode === 'SETTLE' && !d.appointmentId)
    return { ok: false, error: 'Pick the visit to settle.' };
  for (const l of d.lines) {
    if (l.kind === 'SERVICE' && !l.serviceId) return { ok: false, error: 'Pick a service.' };
    if (l.kind === 'ITEM' && !l.name && !l.productId)
      return { ok: false, error: 'Give every item a name.' };
    if (l.kind === 'SERVICE' && l.productId) return { ok: false, error: 'Pick a service.' };
    if (l.kind === 'PACKAGE' && (!l.packageId || l.qty !== 1 || l.holdingId))
      return { ok: false, error: 'Sell one package or membership per line.' };
    if (l.kind !== 'PACKAGE' && l.packageId) return { ok: false, error: 'Pick a package.' };
    if (!!l.holdingId !== !!l.use) return { ok: false, error: 'Pick how the client pays.' };
    if (l.use === 'SESSION' && l.kind !== 'SERVICE')
      return { ok: false, error: 'Package sessions are for services only.' };
    if (l.use === 'DISCOUNT' && l.kind === 'ITEM' && !l.productId)
      return { ok: false, error: 'Member discounts apply to listed products only.' };
    if (l.discount > l.qty * l.unitPrice)
      return { ok: false, error: 'A discount can’t be more than the line’s price.' };
  }

  const teamProblem = await teamPriceProblem(salonId, actorId, d);
  if (teamProblem) return { ok: false, error: teamProblem };

  // Marketing is part of Pro: offers can't be used and new packages or memberships can't be
  // sold on Basic. Sessions and member discounts clients already bought still work.
  const ent = await getEntitlements(salonId);
  if (!ent.pro && d.offerId) return { ok: false, error: proMessage('offers') };
  if (!ent.pro && d.lines.some((l) => l.kind === 'PACKAGE'))
    return { ok: false, error: proMessage('packages') };

  let newPhone: string | null = null;
  if (d.customer.type === 'NEW' && d.customer.phone) {
    newPhone = normalizeIndianPhone(d.customer.phone);
    if (!newPhone) return { ok: false, error: 'That mobile number looks wrong.' };
  }

  try {
    const result = await sql.begin(async (tx) => {
      await takeTurns(tx, `numbers:${salonId}`);
      const [salon] = await tx<{ gst_enabled: boolean; gst_rate: number; gstin: string | null }[]>`
        select gst_enabled, gst_rate::float8 as gst_rate, gstin from salons where id = ${salonId}`;

      // ---- the visit being settled --------------------------------------------------
      type Appt = { id: string; status: string; customer_id: string; staff_id: string | null };
      let appt: Appt | null = null;
      if (d.mode === 'SETTLE') {
        const [row] = await tx<Appt[]>`
          select id, status, customer_id, staff_id from appointments
          where id = ${d.appointmentId!} and salon_id = ${salonId} for update`;
        appt = row ?? null;
        if (!appt) throw new SaleError('This visit was not found.');
        if (appt.status !== 'IN_SERVICE' && appt.status !== 'COMPLETED')
          throw new SaleError('Only a customer in the chair or just finished can be billed.');
        const [paid] =
          await tx`select 1 from bills where appointment_id = ${appt.id} and voided_at is null`;
        if (paid) throw new SaleError('This visit is already paid.');
      }

      // ---- who is paying -----------------------------------------------------------
      let customerId: string | null = appt?.customer_id ?? null;
      if (!appt) {
        if (d.customer.type === 'EXISTING') {
          const [c] = await tx<{ id: string }[]>`
            select id from customers where id = ${d.customer.id} and salon_id = ${salonId}`;
          if (!c) throw new SaleError('That customer was not found.');
          customerId = c.id;
        } else if (d.customer.type === 'NEW' && (newPhone || d.customer.name)) {
          const name = d.customer.name || null;
          if (newPhone) {
            const [c] = await tx<{ id: string }[]>`
              insert into customers (salon_id, phone, name, user_id)
              values (${salonId}, ${newPhone}, ${name ?? 'Walk-in'}, (select id from users where phone = ${newPhone}))
              on conflict (salon_id, phone) where phone is not null
              do update set name = coalesce(${name}, customers.name), updated_at = now()
              returning id`;
            customerId = c.id;
          } else {
            const [c] = await tx<{ id: string }[]>`
              insert into customers (salon_id, name) values (${salonId}, ${name}) returning id`;
            customerId = c.id;
          }
        }
        // A service visit always belongs to someone, even an anonymous walk-in.
        if (!customerId && d.mode === 'WALK_IN') {
          const [c] = await tx<{ id: string }[]>`
            insert into customers (salon_id, name) values (${salonId}, 'Walk-in') returning id`;
          customerId = c.id;
        }
      }

      // ---- what is being sold ---------------------------------------------------------
      const serviceIds = [
        ...new Set(d.lines.filter((l) => l.kind === 'SERVICE').map((l) => l.serviceId!)),
      ];
      const services = serviceIds.length
        ? await tx<
            {
              id: string;
              name: string;
              duration_min: number;
              commission_pct: number | null;
              commission_flat: number | null;
            }[]
          >`
            select id, name, duration_min, commission_pct::float8 as commission_pct, commission_flat
            from services
            where salon_id = ${salonId} and id = any(${serviceIds}::uuid[])`
        : [];
      if (services.length !== serviceIds.length)
        throw new SaleError('Some services are not on this salon’s menu. Refresh the page.');
      const svc = new Map(services.map((s) => [s.id, s]));

      // Products: lock the rows, check they can be sold and that there is enough on the shelf.
      const wanted = new Map<string, number>();
      for (const l of d.lines)
        if (l.productId) wanted.set(l.productId, (wanted.get(l.productId) ?? 0) + l.qty);
      const products = wanted.size
        ? await tx<
            {
              id: string;
              name: string;
              stock: number;
              unit: string;
              active: boolean;
              use: string;
            }[]
          >`
            select id, name, stock, unit, active, use from products
            where salon_id = ${salonId} and id = any(${[...wanted.keys()]}::uuid[])
            order by id for update`
        : [];
      if (products.length !== wanted.size)
        throw new SaleError('Some products are not on your list any more. Refresh the page.');
      const prod = new Map(products.map((p) => [p.id, p]));
      for (const p of products) {
        if (!p.active || p.use === 'PROFESSIONAL')
          throw new SaleError(`${p.name} is not for sale. Refresh the page.`);
        const n = wanted.get(p.id)!;
        if (n > p.stock)
          throw new SaleError(
            p.stock === 0
              ? `${p.name} is out of stock. If you have it, correct the count under Catalog → Products.`
              : `Only ${qtyUnit(p.stock, p.unit)} of ${p.name} in stock. Lower the quantity or correct the count under Catalog → Products.`
          );
      }

      // Plans being sold: they become the client's holdings, so the client must be known.
      const planIds = [...new Set(d.lines.filter((l) => l.packageId).map((l) => l.packageId!))];
      type PlanRow = {
        id: string;
        kind: string;
        name: string;
        validity_days: number | null;
        service_discount_pct: number;
        product_discount_pct: number;
        priority_booking: boolean;
        active: boolean;
        items: { service_id: string; name: string; sessions: number }[];
      };
      const plans = planIds.length
        ? await tx<PlanRow[]>`
            select p.id, p.kind, p.name, p.validity_days, p.service_discount_pct, p.product_discount_pct,
                   p.priority_booking, p.active,
                   coalesce((select json_agg(json_build_object('service_id', i.service_id, 'name', s.name,
                                                               'sessions', i.sessions))
                             from package_items i join services s on s.id = i.service_id
                             where i.package_id = p.id), '[]'::json) as items
            from packages p where p.salon_id = ${salonId} and p.id = any(${planIds}::uuid[])`
        : [];
      if (plans.length !== planIds.length)
        throw new SaleError('Some packages are not on your list any more. Refresh the page.');
      const plan = new Map(plans.map((p) => [p.id, p]));
      for (const p of plans)
        if (!p.active) throw new SaleError(`${p.name} is no longer sold. Refresh the page.`);
      if (plans.length) {
        const [c] = customerId
          ? await tx<
              { phone: string | null }[]
            >`select phone from customers where id = ${customerId}`
          : [];
        if (!c?.phone)
          throw new SaleError(
            'A package or membership belongs to a client. Pick the client, or add their name and mobile number.'
          );
      }

      // Holdings the client is paying with: theirs, live, and (for sessions) not used up.
      const holdingIds = [...new Set(d.lines.filter((l) => l.holdingId).map((l) => l.holdingId!))];
      type HoldingRow = {
        id: string;
        name: string;
        customer_id: string;
        live: boolean;
        service_discount_pct: number;
        product_discount_pct: number;
      };
      const holdings = holdingIds.length
        ? await tx<HoldingRow[]>`
            select id, name, customer_id, service_discount_pct, product_discount_pct,
                   (cancelled_at is null and (expires_at is null or expires_at > now())) as live
            from holdings where salon_id = ${salonId} and id = any(${holdingIds}::uuid[])
            order by id for update`
        : [];
      const holding = new Map(holdings.map((h) => [h.id, h]));
      for (const id of holdingIds) {
        const h = holding.get(id);
        if (!h || h.customer_id !== customerId)
          throw new SaleError(
            'That package or membership belongs to another client. Refresh the page.'
          );
        if (!h.live) throw new SaleError(`${h.name} has expired or was cancelled.`);
      }
      const sessionsWanted = new Map<
        string,
        { holdingId: string; serviceId: string; qty: number }
      >();
      for (const l of d.lines) {
        if (l.use !== 'SESSION') continue;
        const k = `${l.holdingId}:${l.serviceId}`;
        const cur = sessionsWanted.get(k) ?? {
          holdingId: l.holdingId!,
          serviceId: l.serviceId!,
          qty: 0,
        };
        cur.qty += l.qty;
        sessionsWanted.set(k, cur);
      }
      for (const w of sessionsWanted.values()) {
        const [left] = await tx<{ left: number; name: string }[]>`
          select sessions - used as left, name from holding_items
          where holding_id = ${w.holdingId} and service_id = ${w.serviceId}`;
        const h = holding.get(w.holdingId)!;
        if (!left) throw new SaleError(`${h.name} doesn’t include this service.`);
        if (left.left < w.qty)
          throw new SaleError(
            left.left === 0
              ? `No ${left.name} sessions left on ${h.name}.`
              : `Only ${left.left} ${left.name} session${left.left === 1 ? '' : 's'} left on ${h.name}.`
          );
      }

      const members = await tx<{ user_id: string; pct: number }[]>`
        select user_id, commission_pct::float8 as pct from salon_members
        where salon_id = ${salonId} and active and removed_at is null`;
      const pctOf = new Map(members.map((m) => [m.user_id, m.pct]));

      const rate = salon.gst_enabled ? Number(salon.gst_rate) : 0;

      // Each line's own discount first: typed in, member %, or a prepaid session (all of it).
      const own = d.lines.map((l) => {
        const gross = l.qty * l.unitPrice;
        const h = l.holdingId ? holding.get(l.holdingId)! : null;
        const memberPct = !h
          ? 0
          : l.kind === 'SERVICE'
            ? h.service_discount_pct
            : h.product_discount_pct;
        if (l.use === 'DISCOUNT' && memberPct <= 0)
          throw new SaleError(`${h!.name} gives no discount on this.`);
        return l.use === 'SESSION'
          ? gross
          : l.use === 'DISCOUNT'
            ? Math.max(l.discount, memberDiscount(gross, memberPct))
            : l.discount;
      });
      // Then the bill's offer, split over the lines it covers.
      const offer = d.offerId
        ? await checkOffer(tx, salonId, d.offerId, customerId, appt?.id ?? null)
        : null;
      let offerPart = d.lines.map(() => 0);
      let offerTotal = 0;
      if (offer) {
        const split = splitOffer(
          offer,
          d.lines.map((l, i) => ({
            kind: l.kind,
            serviceId: l.serviceId,
            productId: l.productId,
            net: l.qty * l.unitPrice - own[i],
          }))
        );
        if (split.reason) throw new SaleError(`${offer.name}: ${split.reason}`);
        offerPart = split.perLine;
        offerTotal = split.total;
      }

      // Then loyalty points, on whatever is left of each line. A client with a phone collects.
      const loyalty = rulesForPlan(await getLoyaltyRules(salonId, tx), ent.pro);
      const spendable = await lockPoints(tx, salonId, customerId, loyalty);
      let pointsPart = d.lines.map(() => 0);
      if (d.pointsToUse > 0) {
        if (spendable === null)
          throw new SaleError(
            loyalty.enabled
              ? 'Points belong to a client. Pick the client, or add their mobile number.'
              : 'Loyalty points are turned off.'
          );
        const nets = d.lines.map((l, i) => l.qty * l.unitPrice - own[i] - offerPart[i]);
        const problem = redeemProblem(
          loyalty,
          spendable,
          nets.reduce((a, n) => a + n, 0),
          d.pointsToUse
        );
        if (problem) throw new SaleError(problem);
        pointsPart = splitAmount(d.pointsToUse, nets);
      }

      const lines = d.lines.map((l, i) => {
        const staffId =
          l.kind === 'ITEM' ? null : l.staffId === undefined ? (appt?.staff_id ?? null) : l.staffId;
        if (staffId && !pctOf.has(staffId))
          throw new SaleError('One of the stylists is no longer on your team.');
        const gross = l.qty * l.unitPrice;
        const discount = own[i] + offerPart[i] + pointsPart[i];
        const total = gross - discount;
        const tax = gstInside(total, rate);
        const pct = staffId ? (pctOf.get(staffId) ?? 0) : 0;
        // The stylist still earns on a prepaid session, on what the session is worth.
        const earnOn = l.use === 'SESSION' ? gross - gstInside(gross, rate) : total - tax;
        return {
          position: i,
          kind: l.kind,
          serviceId: l.kind === 'SERVICE' ? l.serviceId! : null,
          productId: l.kind === 'ITEM' ? (l.productId ?? null) : null,
          packageId: l.kind === 'PACKAGE' ? l.packageId! : null,
          holdingId: l.holdingId ?? null,
          use: l.use ?? null,
          name:
            l.kind === 'SERVICE'
              ? svc.get(l.serviceId!)!.name
              : l.kind === 'PACKAGE'
                ? plan.get(l.packageId!)!.name
                : l.productId
                  ? prod.get(l.productId)!.name
                  : l.name!,
          qty: l.qty,
          unitPrice: l.unitPrice,
          discount,
          offerDiscount: offerPart[i],
          pointsDiscount: pointsPart[i],
          total,
          tax,
          staffId,
          commission:
            l.kind === 'SERVICE' ? lineCommission(svc.get(l.serviceId!)!, pct, l.qty, earnOn) : 0,
          pct,
        };
      });

      const subtotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
      const discount = lines.reduce((a, l) => a + l.discount, 0);
      const total = subtotal - discount;
      const tax = lines.reduce((a, l) => a + l.tax, 0);
      const due = total + d.tip;
      const paid = d.payments.reduce((a, p) => a + p.amount, 0);
      if (paid > due)
        throw new SaleError('Payments add up to more than the bill. Lower one of them.');
      const status = paid === due ? 'PAID' : paid > 0 ? 'PARTIAL' : 'DUE';
      const earned = spendable === null ? 0 : pointsEarned(total, loyalty.earnPer100);
      const mainMode =
        [...d.payments].sort((a, b) => b.amount - a.amount)[0]?.mode ?? (due === 0 ? 'CASH' : null);

      // ---- the visit record (roadmap rule: every walk-in is a booking row) -----------
      const svcLines = lines.filter((l) => l.kind === 'SERVICE');
      const perService = new Map<string, number>();
      for (const l of svcLines)
        perService.set(l.serviceId!, (perService.get(l.serviceId!) ?? 0) + l.qty * l.unitPrice);
      const svcSubtotal = [...perService.values()].reduce((a, n) => a + n, 0);

      let appointmentId = appt?.id ?? null;
      if (appt) {
        if (appt.status === 'IN_SERVICE') {
          await tx`update appointments set status = 'COMPLETED', finished_at = now(), ends_at = now(), updated_at = now()
                   where id = ${appt.id}`;
        }
        await tx`update customers set last_visit_at = now(), updated_at = now() where id = ${appt.customer_id}`;
      } else if (d.mode === 'WALK_IN') {
        const duration = svcLines.reduce(
          (a, l) => a + svc.get(l.serviceId!)!.duration_min * l.qty,
          0
        );
        const firstStaff = svcLines.find((l) => l.staffId)?.staffId ?? null;
        for (let attempt = 0; attempt < 5 && !appointmentId; attempt++) {
          try {
            const [a] = await tx.savepoint(
              (sp) => sp<{ id: string }[]>`
              insert into appointments (salon_id, customer_id, staff_id, starts_at, ends_at, status, source,
                                        service_date, token, duration_min, price_inr, checked_in_at, started_at,
                                        finished_at, track_code, created_by)
              values (${salonId}, ${customerId}, ${firstStaff}, now() - make_interval(mins => ${duration}::int), now(),
                      'COMPLETED', 'WALK_IN', ${TODAY},
                      (select coalesce(max(token), 0) + 1 from appointments where salon_id = ${salonId} and service_date = ${TODAY}),
                      ${duration}::int, ${svcSubtotal}::int, now(), now(), now(), ${randomToken(6)}, ${actorId})
              returning id`
            );
            appointmentId = a.id;
          } catch (e) {
            if ((e as { constraint_name?: string }).constraint_name !== 'appointments_token_unique')
              throw e;
          }
        }
        if (!appointmentId) throw new Error('Could not record the visit');
        await tx`update customers set last_visit_at = now(), updated_at = now() where id = ${customerId}`;
      }
      if (appointmentId) {
        // The visit's services become what was actually charged.
        await tx`delete from appointment_services where appointment_id = ${appointmentId}`;
        for (const [serviceId, price] of perService) {
          await tx`insert into appointment_services (appointment_id, service_id, price)
                   values (${appointmentId}, ${serviceId}, ${price}::int)`;
        }
        await tx`update appointments set price_inr = ${svcSubtotal}::int, updated_at = now() where id = ${appointmentId}`;
      }

      // ---- the bill ------------------------------------------------------------------
      const receiptCode = randomToken(9);
      let bill: { id: string; bill_no: number } | undefined;
      for (let attempt = 0; attempt < 5 && !bill; attempt++) {
        try {
          [bill] = await tx.savepoint(
            (sp) => sp<{ id: string; bill_no: number }[]>`
            insert into bills (salon_id, customer_id, appointment_id, subtotal, discount, total, tip, tax,
                               gst_rate, gstin, paid, status, kind, payment_mode, bill_no, receipt_code, created_by,
                               offer_id, offer_name, offer_code, offer_discount, points_used, points_earned)
            values (${salonId}, ${customerId}, ${appointmentId}, ${subtotal}::int, ${discount}::int, ${total}::int,
                    ${d.tip}::int, ${tax}::int, ${rate ? rate : null}, ${rate ? salon.gstin : null},
                    ${paid}::int, ${status}, ${appointmentId ? 'VISIT' : 'SALE'}, ${mainMode},
                    (select coalesce(max(bill_no), 0) + 1 from bills where salon_id = ${salonId}),
                    ${receiptCode}, ${actorId}, ${offer?.id ?? null}, ${offer?.name ?? null},
                    ${offer?.code ?? null}, ${offerTotal}::int, ${d.pointsToUse}::int, ${earned}::int)
            returning id, bill_no`
          );
        } catch (e) {
          if ((e as { constraint_name?: string }).constraint_name !== 'bills_salon_bill_no_unique')
            throw e;
        }
      }
      if (!bill) throw new Error('Could not number the bill');

      for (const l of lines) {
        await tx`
          insert into bill_items (bill_id, salon_id, position, kind, service_id, product_id, package_id,
                                  holding_id, name, qty, unit_price, discount, offer_discount, points_discount, total,
                                  tax, staff_id, commission)
          values (${bill.id}, ${salonId}, ${l.position}, ${l.kind}, ${l.serviceId}, ${l.productId}, ${l.packageId},
                  ${l.holdingId}, ${l.name}, ${l.qty}::int, ${l.unitPrice}::int, ${l.discount}::int,
                  ${l.offerDiscount}::int, ${l.pointsDiscount}::int, ${l.total}::int, ${l.tax}::int, ${l.staffId}, ${l.commission}::int)`;
      }
      for (const w of sessionsWanted.values()) {
        await tx`update holding_items set used = used + ${w.qty}::int
                 where holding_id = ${w.holdingId} and service_id = ${w.serviceId}`;
        await tx`insert into redemptions (salon_id, holding_id, service_id, bill_id, qty)
                 values (${salonId}, ${w.holdingId}, ${w.serviceId}, ${bill.id}, ${w.qty}::int)`;
      }
      for (const l of lines) {
        if (!l.packageId) continue;
        const p = plan.get(l.packageId)!;
        const [h] = await tx<{ id: string }[]>`
          insert into holdings (salon_id, customer_id, package_id, kind, name, price, bill_id, expires_at,
                                service_discount_pct, product_discount_pct, priority_booking, created_by)
          values (${salonId}, ${customerId}, ${p.id}, ${p.kind}, ${p.name}, ${l.total}::int, ${bill.id},
                  ${p.validity_days === null ? null : sql`now() + make_interval(days => ${p.validity_days}::int)`},
                  ${p.service_discount_pct}, ${p.product_discount_pct}, ${p.priority_booking}, ${actorId})
          returning id`;
        for (const it of p.items)
          await tx`insert into holding_items (holding_id, service_id, name, sessions)
                   values (${h.id}, ${it.service_id}, ${it.name}, ${it.sessions}::int)`;
      }
      for (const [productId, n] of wanted) {
        const after = prod.get(productId)!.stock - n;
        await tx`update products set stock = ${after}::int, updated_at = now() where id = ${productId}`;
        await tx`insert into stock_moves (salon_id, product_id, reason, change, stock_after, bill_id, created_by)
                 values (${salonId}, ${productId}, 'SOLD', ${-n}::int, ${after}::int, ${bill.id}, ${actorId})`;
      }
      for (const p of d.payments) {
        await tx`insert into bill_payments (bill_id, salon_id, mode, amount, created_by)
                 values (${bill.id}, ${salonId}, ${p.mode}, ${p.amount}::int, ${actorId})`;
      }
      // Staff pay reads staff_earnings: one row per stylist on this bill.
      const perStaff = new Map<string, { amount: number; pct: number }>();
      for (const l of lines) {
        if (!l.staffId || !l.commission) continue;
        const cur = perStaff.get(l.staffId) ?? { amount: 0, pct: l.pct };
        cur.amount += l.commission;
        perStaff.set(l.staffId, cur);
      }
      for (const [staffId, e] of perStaff) {
        await tx`insert into staff_earnings (salon_id, staff_id, bill_id, amount, commission_pct)
                 values (${salonId}, ${staffId}, ${bill.id}, ${e.amount}::int, ${e.pct})`;
      }

      if (spendable !== null)
        await recordSalePoints(tx, {
          salonId,
          customerId: customerId!,
          billId: bill.id,
          actorId,
          used: d.pointsToUse,
          earned,
          welcome: loyalty.welcomePoints,
        });

      return { billId: bill.id, billNo: bill.bill_no, receiptCode, total, paid, due, earned };
    });

    await audit({
      actorId,
      action: 'bill.created',
      targetType: 'bill',
      targetId: result.billId,
      salonId,
      meta: {
        billNo: result.billNo,
        total: result.total,
        paid: result.paid,
        tip: d.tip,
        mode: d.mode as PosMode,
        offerId: d.offerId ?? null,
        pointsUsed: d.pointsToUse,
        payments: d.payments,
      },
    });
    await onReceipt(result.billId);
    return {
      ok: true,
      billId: result.billId,
      billNo: result.billNo,
      total: result.total,
      paid: result.paid,
      balance: result.due - result.paid,
      receiptCode: result.receiptCode,
      pointsEarned: result.earned,
    };
  } catch (e) {
    if (e instanceof SaleError || e instanceof OfferError) return { ok: false, error: e.message };
    if ((e as { constraint_name?: string }).constraint_name === 'bills_one_per_appointment')
      return { ok: false, error: 'This visit is already paid.' };
    throw e;
  }
}

const paymentInput = z.object({
  billId: z.string().uuid(),
  mode: z.enum(MODES),
  amount: z.number().int('Whole rupees only').min(1, 'Enter an amount'),
  reference: z.string().trim().max(60).optional(),
});

/** Collect (part of) the balance on a bill that was saved unpaid or part paid. */
export async function addPayment(salonId: string, actorId: string, input: unknown) {
  const parsed = paymentInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const res = await sql.begin(async (tx) => {
    const [b] = await tx<
      { total: number; tip: number; paid: number; voided: boolean; bill_no: number }[]
    >`
      select total, tip, paid, (voided_at is not null) as voided, bill_no from bills
      where id = ${d.billId} and salon_id = ${salonId} for update`;
    if (!b) return { ok: false as const, error: 'This bill was not found.' };
    if (b.voided) return { ok: false as const, error: 'This bill is void.' };
    const balance = b.total + b.tip - b.paid;
    if (balance <= 0) return { ok: false as const, error: 'This bill is already fully paid.' };
    if (d.amount > balance)
      return {
        ok: false as const,
        error: `Only ₹${balance.toLocaleString('en-IN')} is left to pay.`,
      };
    await tx`insert into bill_payments (bill_id, salon_id, mode, amount, reference, created_by)
             values (${d.billId}, ${salonId}, ${d.mode}, ${d.amount}::int, ${d.reference || null}, ${actorId})`;
    const paid = b.paid + d.amount;
    await tx`update bills set paid = ${paid}::int,
               status = ${paid === b.total + b.tip ? 'PAID' : 'PARTIAL'},
               payment_mode = coalesce(payment_mode, ${d.mode}), updated_at = now()
             where id = ${d.billId}`;
    return { ok: true as const, billNo: b.bill_no, balance: balance - d.amount };
  });
  if (res.ok) {
    await audit({
      actorId,
      action: 'bill.payment',
      targetType: 'bill',
      targetId: d.billId,
      salonId,
      meta: { billNo: res.billNo, amount: d.amount, mode: d.mode },
    });
  }
  return res;
}

// ---- data for the POS screen ---------------------------------------------------------

export interface PosService {
  id: string;
  name: string;
  /** The salon's own category name (top category › sub-category). */
  category: string;
  price: number;
  mrp: number | null;
  durationMin: number;
  photoId: string | null;
}
export interface PosProduct {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  price: number;
  mrp: number | null;
  stock: number;
  unit: string;
  reorderLevel: number;
}
export interface PosStaff {
  userId: string;
  name: string;
}
export interface PosVisit {
  id: string;
  token: number | null;
  status: string;
  customerId: string | null;
  customerName: string;
  phone: string | null;
  staffId: string | null;
  source: string;
  lines: { serviceId: string; name: string; price: number }[];
}
export interface PosPlan {
  id: string;
  kind: 'PACKAGE' | 'MEMBERSHIP';
  name: string;
  price: number;
  validityDays: number | null;
  serviceDiscountPct: number;
  productDiscountPct: number;
  items: { serviceId: string; name: string; sessions: number; price: number }[];
}
export interface PosData {
  salon: { name: string; gstEnabled: boolean; gstRate: number; upiId: string | null };
  services: PosService[];
  products: PosProduct[];
  plans: PosPlan[];
  offers: PosOffer[];
  loyalty: LoyaltyRules;
  /** Pro or trial: packages, memberships, offers and earning points. */
  pro: boolean;
  staff: PosStaff[];
  toSettle: PosVisit[];
}

export async function getPosData(salonId: string): Promise<PosData> {
  const [[salon], services, products, staff, toSettle, plans, offers, loyalty] = await Promise.all([
    sql<PosData['salon'][]>`
      select name, gst_enabled as "gstEnabled", gst_rate::float8 as "gstRate", upi_id as "upiId"
      from salons where id = ${salonId}`,
    sql<PosService[]>`
      select s.id, s.name, s.price, s.mrp, s.duration_min as "durationMin", s.photo_id as "photoId",
             coalesce(case when p.id is null then c.name else p.name || ' › ' || c.name end, 'Other') as category
      from services s
      left join service_categories c on c.id = s.category_id
      left join service_categories p on p.id = c.parent_id
      where s.salon_id = ${salonId} and s.active
      order by coalesce(p.position, c.position), (p.id is not null), c.position, s.position, s.name`,
    sql<PosProduct[]>`
      select id, name, brand, category, price, mrp, stock, unit, reorder_level as "reorderLevel"
      from products where salon_id = ${salonId} and active and use <> 'PROFESSIONAL'
      order by lower(name) limit 2000`,
    sql<PosStaff[]>`
      select m.user_id as "userId", coalesce(m.display_name, u.name, 'Staff') as name
      from salon_members m join users u on u.id = m.user_id
      where m.salon_id = ${salonId} and m.active and m.removed_at is null
        and (m.serves_customers or m.role = 'STAFF')
      order by name`,
    // Visits from today and the last 2 days that are done (or in the chair) but not paid.
    sql<PosVisit[]>`
      select a.id, a.token, a.status, a.customer_id as "customerId",
             coalesce(c.name, 'Walk-in') as "customerName", c.phone,
             a.staff_id as "staffId", a.source,
             coalesce((select json_agg(json_build_object('serviceId', x.service_id, 'name', s.name, 'price', x.price)
                                       order by s.name)
                       from appointment_services x join services s on s.id = x.service_id
                       where x.appointment_id = a.id), '[]'::json) as lines
      from appointments a left join customers c on c.id = a.customer_id
      where a.salon_id = ${salonId} and a.status in ('IN_SERVICE', 'COMPLETED')
        and a.service_date >= ${TODAY} - 2
        and not exists (select 1 from bills b where b.appointment_id = a.id and b.voided_at is null)
      order by coalesce(a.finished_at, a.started_at) desc nulls last
      limit 40`,
    sql<PosPlan[]>`
      select p.id, p.kind, p.name, p.price, p.validity_days as "validityDays",
             p.service_discount_pct as "serviceDiscountPct", p.product_discount_pct as "productDiscountPct",
             coalesce((select json_agg(json_build_object('serviceId', i.service_id, 'name', s.name,
                                                         'sessions', i.sessions, 'price', s.price) order by s.name)
                       from package_items i join services s on s.id = i.service_id
                       where i.package_id = p.id), '[]'::json) as items
      from packages p where p.salon_id = ${salonId} and p.active
      order by p.kind, p.price, lower(p.name)`,
    liveOffers(salonId),
    getLoyaltyRules(salonId),
  ]);
  const { pro } = await getEntitlements(salonId);
  return {
    salon,
    services,
    products,
    plans: pro ? plans : [],
    offers,
    loyalty: rulesForPlan(loyalty, pro),
    staff,
    toSettle,
    pro,
  };
}

export interface CustomerHit {
  id: string;
  name: string;
  phone: string | null;
  visits: number;
  blocked: boolean;
}

export async function searchCustomers(salonId: string, q: string): Promise<CustomerHit[]> {
  const term = q.trim().slice(0, 40);
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, '');
  return sql<CustomerHit[]>`
    select c.id, c.name, c.phone,
           (select count(*)::int from appointments a where a.customer_id = c.id and a.status = 'COMPLETED') as visits,
           (c.blocked_at is not null) as blocked
    from customers c
    where c.salon_id = ${salonId} and c.phone is not null
      and (c.name ilike ${'%' + term + '%'} ${digits.length >= 3 ? sql`or c.phone like ${'%' + digits + '%'}` : sql``})
    order by c.last_visit_at desc nulls last
    limit 8`;
}
