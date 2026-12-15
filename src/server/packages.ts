import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import type { HoldingState, PlanKind } from '@/lib/packages';

/**
 * Packages and memberships ("plans"). Selling one at the POS (createSale) gives the client a
 * holding, a copy of the plan's terms; editing a plan never changes holdings already sold.
 */

export interface PlanItem {
  serviceId: string;
  name: string;
  sessions: number;
  /** The service's menu price today, to show what the plan is worth. */
  price: number;
}

export interface Plan {
  id: string;
  kind: PlanKind;
  name: string;
  description: string | null;
  price: number;
  validityDays: number | null;
  serviceDiscountPct: number;
  productDiscountPct: number;
  priorityBooking: boolean;
  active: boolean;
  items: PlanItem[];
  sold: number;
  activeHolders: number;
  revenue: number;
}

export type PlanResult =
  { ok: true; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** A holding counts as active when it isn't cancelled or expired and (for a package) has sessions left. */
const STATE = sql`
  case when h.cancelled_at is not null then 'CANCELLED'
       when h.expires_at is not null and h.expires_at <= now() then 'EXPIRED'
       when h.kind = 'PACKAGE' and not exists (
              select 1 from holding_items x where x.holding_id = h.id and x.used < x.sessions) then 'USED_UP'
       else 'ACTIVE' end`;

export async function listPlans(salonId: string, kind: PlanKind): Promise<Plan[]> {
  return sql<Plan[]>`
    select p.id, p.kind, p.name, p.description, p.price, p.validity_days as "validityDays",
           p.service_discount_pct as "serviceDiscountPct", p.product_discount_pct as "productDiscountPct",
           p.priority_booking as "priorityBooking", p.active,
           coalesce((select json_agg(json_build_object('serviceId', i.service_id, 'name', s.name,
                                                       'sessions', i.sessions, 'price', s.price)
                                     order by s.name)
                     from package_items i join services s on s.id = i.service_id
                     where i.package_id = p.id), '[]'::json) as items,
           (select count(*)::int from holdings h where h.package_id = p.id and h.cancelled_at is null) as sold,
           (select count(*)::int from holdings h where h.package_id = p.id and ${STATE} = 'ACTIVE') as "activeHolders",
           (select coalesce(sum(h.price), 0)::int from holdings h
             where h.package_id = p.id and h.cancelled_at is null) as revenue
    from packages p
    where p.salon_id = ${salonId} and p.kind = ${kind}
    order by p.active desc, p.price, lower(p.name)`;
}

const pct = z
  .number()
  .int('Whole numbers only')
  .min(0, 'Can’t be negative')
  .max(100, 'At most 100%');

const planInput = z
  .object({
    kind: z.enum(['PACKAGE', 'MEMBERSHIP']),
    name: z.string().trim().min(2, 'Give it a name').max(60, 'Keep it under 60 characters'),
    description: z
      .string()
      .trim()
      .max(300, 'Keep it under 300 characters')
      .transform((v) => v || null)
      .nullable()
      .default(null),
    price: z
      .number({ message: 'Enter the price' })
      .int('Whole rupees only')
      .min(0, 'Can’t be negative')
      .max(500000, 'That looks too high'),
    validityDays: z
      .number({ message: 'Enter the number of days' })
      .int('Whole days only')
      .min(1, 'At least 1 day')
      .max(1825, 'At most 5 years')
      .nullable(),
    serviceDiscountPct: pct.default(0),
    productDiscountPct: pct.default(0),
    priorityBooking: z.boolean().default(false),
    items: z
      .array(
        z.object({
          serviceId: z.string().uuid(),
          sessions: z
            .number({ message: 'Enter sessions' })
            .int('Whole sessions only')
            .min(1, 'At least 1 session')
            .max(100, 'At most 100'),
        })
      )
      .max(20, 'At most 20 services')
      .default([]),
  })
  .superRefine((d, ctx) => {
    if (d.kind === 'PACKAGE' && d.items.length === 0)
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Add at least one service' });
    if (
      d.kind === 'MEMBERSHIP' &&
      !d.items.length &&
      !d.serviceDiscountPct &&
      !d.productDiscountPct &&
      !d.priorityBooking
    )
      ctx.addIssue({
        code: 'custom',
        path: ['serviceDiscountPct'],
        message: 'Give members a discount, free sessions or priority booking',
      });
    if (new Set(d.items.map((i) => i.serviceId)).size !== d.items.length)
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Each service only once' });
  });

function parse(input: unknown) {
  const parsed = planInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path[0]?.toString() || '_'] ??= i.message;
    return { ok: false as const, fieldErrors };
  }
  const d = parsed.data;
  // A package is sessions only; the discount fields are a membership benefit.
  if (d.kind === 'PACKAGE') {
    d.serviceDiscountPct = 0;
    d.productDiscountPct = 0;
    d.priorityBooking = false;
  }
  return { ok: true as const, data: d };
}

function clash(e: unknown): PlanResult | null {
  if ((e as { constraint_name?: string }).constraint_name === 'packages_salon_name_unique')
    return { ok: false, fieldErrors: { name: 'You already have one with this name' } };
  return null;
}

async function checkServices(salonId: string, ids: string[]) {
  if (!ids.length) return true;
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from services where salon_id = ${salonId} and id = any(${ids}::uuid[])`;
  return r.n === ids.length;
}

export async function savePlan(
  salonId: string,
  actorId: string,
  id: string | null,
  input: unknown
): Promise<PlanResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const d = p.data;
  if (
    !(await checkServices(
      salonId,
      d.items.map((i) => i.serviceId)
    ))
  )
    return { ok: false, error: 'Some services are no longer on your menu. Refresh the page.' };
  try {
    const planId = await sql.begin(async (tx) => {
      let pid = id;
      if (pid) {
        const [row] = await tx<{ id: string }[]>`
          update packages set name = ${d.name}, description = ${d.description}, price = ${d.price},
                 validity_days = ${d.validityDays}, service_discount_pct = ${d.serviceDiscountPct},
                 product_discount_pct = ${d.productDiscountPct}, priority_booking = ${d.priorityBooking},
                 updated_at = now()
          where id = ${pid} and salon_id = ${salonId} and kind = ${d.kind}
          returning id`;
        if (!row) return null;
        await tx`delete from package_items where package_id = ${pid}`;
      } else {
        const [row] = await tx<{ id: string }[]>`
          insert into packages (salon_id, kind, name, description, price, validity_days,
                                service_discount_pct, product_discount_pct, priority_booking)
          values (${salonId}, ${d.kind}, ${d.name}, ${d.description}, ${d.price}, ${d.validityDays},
                  ${d.serviceDiscountPct}, ${d.productDiscountPct}, ${d.priorityBooking})
          returning id`;
        pid = row.id;
      }
      for (const i of d.items)
        await tx`insert into package_items (package_id, service_id, sessions)
                 values (${pid}, ${i.serviceId}, ${i.sessions})`;
      return pid;
    });
    if (!planId) return { ok: false, error: 'This plan was not found. Refresh the page.' };
    await audit({
      actorId,
      action: id ? 'plan.updated' : 'plan.created',
      targetType: 'package',
      targetId: planId,
      salonId,
      meta: { kind: d.kind, name: d.name, price: d.price },
    });
    return { ok: true, id: planId };
  } catch (e) {
    const c = clash(e);
    if (c) return c;
    throw e;
  }
}

export async function setPlanActive(
  salonId: string,
  actorId: string,
  id: string,
  active: boolean
): Promise<PlanResult> {
  try {
    const [row] = await sql<{ name: string }[]>`
      update packages set active = ${active}, updated_at = now()
      where id = ${id} and salon_id = ${salonId} returning name`;
    if (!row) return { ok: false, error: 'This plan was not found.' };
    await audit({
      actorId,
      action: active ? 'plan.shown' : 'plan.hidden',
      targetType: 'package',
      targetId: id,
      salonId,
      meta: { name: row.name },
    });
    return { ok: true };
  } catch (e) {
    if ((e as { constraint_name?: string }).constraint_name === 'packages_salon_name_unique')
      return { ok: false, error: 'Another plan already uses this name. Rename one first.' };
    throw e;
  }
}

/** Only a plan nobody has bought can be deleted; otherwise hide it. */
export async function deletePlan(
  salonId: string,
  actorId: string,
  id: string
): Promise<PlanResult> {
  const [sold] = await sql`
    select 1 from holdings where package_id = ${id} and salon_id = ${salonId} limit 1`;
  if (sold) return { ok: false, error: 'Clients have bought this plan, so it can only be hidden.' };
  const [row] = await sql<{ name: string }[]>`
    delete from packages where id = ${id} and salon_id = ${salonId}
      and not exists (select 1 from bill_items where package_id = ${id})
    returning name`;
  if (!row) return { ok: false, error: 'This plan can’t be deleted. Hide it instead.' };
  await audit({
    actorId,
    action: 'plan.deleted',
    targetType: 'package',
    targetId: id,
    salonId,
    meta: { name: row.name },
  });
  return { ok: true };
}

// ---- what clients hold ----------------------------------------------------------------

export interface HoldingItem {
  serviceId: string;
  name: string;
  sessions: number;
  used: number;
}

export interface Holding {
  id: string;
  kind: PlanKind;
  name: string;
  price: number;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  startsAt: Date;
  expiresAt: Date | null;
  cancelledAt: Date | null;
  serviceDiscountPct: number;
  productDiscountPct: number;
  priorityBooking: boolean;
  billNo: number | null;
  state: HoldingState;
  items: HoldingItem[];
}

const HOLDING_COLS = sql`
  h.id, h.kind, h.name, h.price, h.customer_id as "customerId",
  coalesce(c.name, 'Client') as "customerName", c.phone as "customerPhone",
  h.starts_at as "startsAt", h.expires_at as "expiresAt", h.cancelled_at as "cancelledAt",
  h.service_discount_pct as "serviceDiscountPct", h.product_discount_pct as "productDiscountPct",
  h.priority_booking as "priorityBooking", b.bill_no as "billNo",
  ${STATE} as state,
  coalesce((select json_agg(json_build_object('serviceId', x.service_id, 'name', x.name,
                                              'sessions', x.sessions, 'used', x.used) order by x.name)
            from holding_items x where x.holding_id = h.id), '[]'::json) as items`;

export type HoldingFilter = 'active' | 'expired' | 'used' | 'all';

export async function listHoldings(
  salonId: string,
  kind: PlanKind,
  filter: HoldingFilter,
  q = ''
): Promise<{ rows: Holding[]; counts: Record<HoldingFilter, number> }> {
  const term = q.trim().slice(0, 40);
  const digits = term.replace(/\D/g, '');
  const search = term
    ? sql`and (c.name ilike ${'%' + term + '%'} or h.name ilike ${'%' + term + '%'}
               ${digits.length >= 3 ? sql`or c.phone like ${'%' + digits + '%'}` : sql``})`
    : sql``;
  const want =
    filter === 'active'
      ? sql`and ${STATE} = 'ACTIVE'`
      : filter === 'expired'
        ? sql`and ${STATE} = 'EXPIRED'`
        : filter === 'used'
          ? sql`and ${STATE} = 'USED_UP'`
          : sql``;
  const [rows, [counts]] = await Promise.all([
    sql<Holding[]>`
      select ${HOLDING_COLS}
      from holdings h
      join customers c on c.id = h.customer_id
      left join bills b on b.id = h.bill_id
      where h.salon_id = ${salonId} and h.kind = ${kind} ${want} ${search}
      order by (${STATE} = 'ACTIVE') desc, h.expires_at nulls last, h.created_at desc
      limit 300`,
    sql<Record<HoldingFilter, number>[]>`
      select count(*) filter (where s = 'ACTIVE')::int as active,
             count(*) filter (where s = 'EXPIRED')::int as expired,
             count(*) filter (where s = 'USED_UP')::int as used,
             count(*)::int as all
      from (select ${STATE} as s from holdings h where h.salon_id = ${salonId} and h.kind = ${kind}) t`,
  ]);
  return { rows, counts };
}

/** Everything a client holds, newest first (client panel). */
export async function customerHoldings(salonId: string, customerId: string): Promise<Holding[]> {
  return sql<Holding[]>`
    select ${HOLDING_COLS}
    from holdings h
    join customers c on c.id = h.customer_id
    left join bills b on b.id = h.bill_id
    where h.salon_id = ${salonId} and h.customer_id = ${customerId}
    order by (${STATE} = 'ACTIVE') desc, h.created_at desc
    limit 50`;
}

/** What a client can use at the POS right now: active holdings only. */
export async function customerWallet(salonId: string, customerId: string): Promise<Holding[]> {
  return sql<Holding[]>`
    select ${HOLDING_COLS}
    from holdings h
    join customers c on c.id = h.customer_id
    left join bills b on b.id = h.bill_id
    where h.salon_id = ${salonId} and h.customer_id = ${customerId} and ${STATE} = 'ACTIVE'
    order by h.expires_at nulls last, h.created_at`;
}

export interface PlanService {
  id: string;
  name: string;
  price: number;
  category: string;
}

/** The menu, for picking a plan's services. */
export async function planServices(salonId: string): Promise<PlanService[]> {
  return sql<PlanService[]>`
    select s.id, s.name, s.price,
           coalesce(case when p.id is null then c.name else p.name || ' › ' || c.name end, 'Other') as category
    from services s
    left join service_categories c on c.id = s.category_id
    left join service_categories p on p.id = c.parent_id
    where s.salon_id = ${salonId} and s.active
    order by coalesce(p.position, c.position), (p.id is not null), c.position, s.position, s.name`;
}
