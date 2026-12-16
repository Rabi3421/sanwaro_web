import { getEntitlements } from './entitlements';
import 'server-only';
import { z } from 'zod';
import type postgres from 'postgres';
import { sql } from './db';
import { audit } from './audit';
import {
  cleanCode,
  todayIst,
  type OfferKind,
  type OfferRule,
  type OfferScope,
  type OfferState,
} from '@/lib/offers';

/**
 * Offers and promo codes. A bill uses at most one offer (createSale checks it with checkOffer);
 * uses are counted from bills that aren't void.
 */

const TODAY = sql`(now() at time zone 'Asia/Kolkata')::date`;
const USES = sql`(select count(*)::int from bills b where b.offer_id = o.id and b.voided_at is null)`;
const STATE = sql`
  case when not o.active then 'PAUSED'
       when o.usage_limit is not null and ${USES} >= o.usage_limit then 'USED_UP'
       when o.ends_on is not null and o.ends_on < ${TODAY} then 'ENDED'
       when o.starts_on > ${TODAY} then 'SCHEDULED'
       else 'LIVE' end`;

export interface Offer extends OfferRule {
  id: string;
  name: string;
  description: string | null;
  code: string | null;
  startsOn: string;
  endsOn: string | null;
  usageLimit: number | null;
  perClientLimit: number | null;
  newClientsOnly: boolean;
  showOnline: boolean;
  active: boolean;
  state: OfferState;
  uses: number;
  discountGiven: number;
  billed: number;
}

const COLS = sql`
  o.id, o.name, o.description, o.code, o.kind, o.value, o.max_discount as "maxDiscount",
  o.min_bill as "minBill", o.applies_to as "appliesTo",
  coalesce((select array_agg(x.service_id) from offer_services x where x.offer_id = o.id), '{}') as "serviceIds",
  to_char(o.starts_on, 'YYYY-MM-DD') as "startsOn", to_char(o.ends_on, 'YYYY-MM-DD') as "endsOn",
  o.usage_limit as "usageLimit", o.per_client_limit as "perClientLimit",
  o.new_clients_only as "newClientsOnly", o.show_online as "showOnline", o.active,
  ${STATE} as state`;

export async function listOffers(salonId: string): Promise<Offer[]> {
  return sql<Offer[]>`
    select ${COLS}, ${USES} as uses,
           (select coalesce(sum(b.offer_discount), 0)::int from bills b
             where b.offer_id = o.id and b.voided_at is null) as "discountGiven",
           (select coalesce(sum(b.total), 0)::int from bills b
             where b.offer_id = o.id and b.voided_at is null) as billed
    from offers o
    where o.salon_id = ${salonId}
    order by case ${STATE} when 'LIVE' then 0 when 'SCHEDULED' then 1 when 'PAUSED' then 2 else 3 end,
             o.ends_on nulls last, o.created_at desc`;
}

/** Offers the POS can apply today. */
export type PosOffer = Pick<
  Offer,
  | 'id'
  | 'name'
  | 'code'
  | 'kind'
  | 'value'
  | 'maxDiscount'
  | 'minBill'
  | 'appliesTo'
  | 'serviceIds'
  | 'perClientLimit'
  | 'newClientsOnly'
  | 'endsOn'
>;

export async function liveOffers(salonId: string): Promise<PosOffer[]> {
  // Offers are part of Pro: on Basic none apply.
  if (!(await getEntitlements(salonId)).pro) return [];
  return sql<PosOffer[]>`
    select o.id, o.name, o.code, o.kind, o.value, o.max_discount as "maxDiscount", o.min_bill as "minBill",
           o.applies_to as "appliesTo",
           coalesce((select array_agg(x.service_id) from offer_services x where x.offer_id = o.id), '{}') as "serviceIds",
           o.per_client_limit as "perClientLimit", o.new_clients_only as "newClientsOnly",
           to_char(o.ends_on, 'YYYY-MM-DD') as "endsOn"
    from offers o
    where o.salon_id = ${salonId} and ${STATE} = 'LIVE'
    order by o.name`;
}

export interface PublicOffer {
  id: string;
  name: string;
  description: string | null;
  code: string | null;
  kind: OfferKind;
  value: number;
  maxDiscount: number | null;
  minBill: number;
  appliesTo: OfferScope;
  endsOn: string | null;
  newClientsOnly: boolean;
}

/** Live offers the owner chose to show on the salon's public page. */
export async function publicOffers(salonId: string): Promise<PublicOffer[]> {
  if (!(await getEntitlements(salonId)).pro) return [];
  return sql<PublicOffer[]>`
    select o.id, o.name, o.description, o.code, o.kind, o.value, o.max_discount as "maxDiscount",
           o.min_bill as "minBill", o.applies_to as "appliesTo", to_char(o.ends_on, 'YYYY-MM-DD') as "endsOn",
           o.new_clients_only as "newClientsOnly"
    from offers o
    where o.salon_id = ${salonId} and o.show_online and ${STATE} = 'LIVE'
    order by o.ends_on nulls last, o.name
    limit 6`;
}

// ---- create / edit ------------------------------------------------------------------------

export type OfferResult =
  { ok: true; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const optInt = (label: string) =>
  z
    .number({ message: `Enter ${label}` })
    .int('Whole numbers only')
    .min(1, 'At least 1')
    .max(1_000_000, 'That looks too high')
    .nullable()
    .default(null);

const offerInput = z
  .object({
    name: z.string().trim().min(2, 'Give the offer a name').max(60, 'Keep it under 60 characters'),
    description: z
      .string()
      .trim()
      .max(300, 'Keep it under 300 characters')
      .transform((v) => v || null)
      .nullable()
      .default(null),
    code: z
      .string()
      .transform((v) => cleanCode(v) || null)
      .nullable()
      .default(null)
      .refine((v) => v === null || v.length >= 3, 'At least 3 letters or digits'),
    kind: z.enum(['PERCENT', 'FLAT']),
    value: z
      .number({ message: 'Enter the discount' })
      .int('Whole numbers only')
      .min(1, 'At least 1'),
    maxDiscount: optInt('the cap'),
    minBill: z.number().int('Whole rupees only').min(0).max(1_000_000).default(0),
    appliesTo: z.enum(['ALL', 'SERVICES', 'PRODUCTS', 'SOME_SERVICES']),
    serviceIds: z.array(z.string().uuid()).max(100).default([]),
    startsOn: z.string().refine(isDate, 'Pick a start date'),
    endsOn: z
      .string()
      .nullable()
      .default(null)
      .transform((v) => v || null)
      .refine((v) => v === null || isDate(v), 'Pick an end date'),
    usageLimit: optInt('a limit'),
    perClientLimit: optInt('a limit'),
    newClientsOnly: z.boolean().default(false),
    showOnline: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    if (d.kind === 'PERCENT' && d.value > 100)
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'At most 100%' });
    if (d.kind === 'FLAT' && d.value > 100_000)
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'That looks too high' });
    if (d.endsOn && d.endsOn < d.startsOn)
      ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'Ends before it starts' });
    if (d.appliesTo === 'SOME_SERVICES' && !d.serviceIds.length)
      ctx.addIssue({ code: 'custom', path: ['serviceIds'], message: 'Pick at least one service' });
  });

function parse(input: unknown) {
  const parsed = offerInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path[0]?.toString() || '_'] ??= i.message;
    return { ok: false as const, fieldErrors };
  }
  const d = parsed.data;
  if (d.kind === 'FLAT') d.maxDiscount = null;
  if (d.appliesTo !== 'SOME_SERVICES') d.serviceIds = [];
  d.serviceIds = [...new Set(d.serviceIds)];
  return { ok: true as const, data: d };
}

export async function saveOffer(
  salonId: string,
  actorId: string,
  id: string | null,
  input: unknown
): Promise<OfferResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const d = p.data;
  if (d.serviceIds.length) {
    const [r] = await sql<{ n: number }[]>`
      select count(*)::int as n from services where salon_id = ${salonId} and id = any(${d.serviceIds}::uuid[])`;
    if (r.n !== d.serviceIds.length)
      return { ok: false, error: 'Some services are no longer on your menu. Refresh the page.' };
  }
  try {
    const offerId = await sql.begin(async (tx) => {
      let oid = id;
      if (oid) {
        const [row] = await tx<{ id: string }[]>`
          update offers set name = ${d.name}, description = ${d.description}, code = ${d.code},
                 kind = ${d.kind}, value = ${d.value}, max_discount = ${d.maxDiscount}, min_bill = ${d.minBill},
                 applies_to = ${d.appliesTo}, starts_on = ${d.startsOn}, ends_on = ${d.endsOn},
                 usage_limit = ${d.usageLimit}, per_client_limit = ${d.perClientLimit},
                 new_clients_only = ${d.newClientsOnly}, show_online = ${d.showOnline}, updated_at = now()
          where id = ${oid} and salon_id = ${salonId}
          returning id`;
        if (!row) return null;
        await tx`delete from offer_services where offer_id = ${oid}`;
      } else {
        const [row] = await tx<{ id: string }[]>`
          insert into offers (salon_id, name, description, code, kind, value, max_discount, min_bill, applies_to,
                              starts_on, ends_on, usage_limit, per_client_limit, new_clients_only, show_online,
                              created_by)
          values (${salonId}, ${d.name}, ${d.description}, ${d.code}, ${d.kind}, ${d.value}, ${d.maxDiscount},
                  ${d.minBill}, ${d.appliesTo}, ${d.startsOn}, ${d.endsOn}, ${d.usageLimit}, ${d.perClientLimit},
                  ${d.newClientsOnly}, ${d.showOnline}, ${actorId})
          returning id`;
        oid = row.id;
      }
      for (const s of d.serviceIds)
        await tx`insert into offer_services (offer_id, service_id) values (${oid}, ${s})`;
      return oid;
    });
    if (!offerId) return { ok: false, error: 'This offer was not found. Refresh the page.' };
    await audit({
      actorId,
      action: id ? 'offer.updated' : 'offer.created',
      targetType: 'offer',
      targetId: offerId,
      salonId,
      meta: { name: d.name, code: d.code, kind: d.kind, value: d.value },
    });
    return { ok: true, id: offerId };
  } catch (e) {
    if ((e as { constraint_name?: string }).constraint_name === 'offers_salon_code_unique')
      return { ok: false, fieldErrors: { code: 'Another offer already uses this code' } };
    throw e;
  }
}

export async function setOfferActive(
  salonId: string,
  actorId: string,
  id: string,
  active: boolean
): Promise<OfferResult> {
  const [row] = await sql<{ name: string }[]>`
    update offers set active = ${active}, updated_at = now()
    where id = ${id} and salon_id = ${salonId} returning name`;
  if (!row) return { ok: false, error: 'This offer was not found.' };
  await audit({
    actorId,
    action: active ? 'offer.resumed' : 'offer.paused',
    targetType: 'offer',
    targetId: id,
    salonId,
    meta: { name: row.name },
  });
  return { ok: true };
}

/** An offer that was used stays for the record; pause it instead. */
export async function deleteOffer(
  salonId: string,
  actorId: string,
  id: string
): Promise<OfferResult> {
  const [row] = await sql<{ name: string }[]>`
    delete from offers o where o.id = ${id} and o.salon_id = ${salonId}
      and not exists (select 1 from bills b where b.offer_id = o.id)
    returning o.name`;
  if (!row) return { ok: false, error: 'This offer was used on bills, so it can only be paused.' };
  await audit({
    actorId,
    action: 'offer.deleted',
    targetType: 'offer',
    targetId: id,
    salonId,
    meta: { name: row.name },
  });
  return { ok: true };
}

// ---- at the till ----------------------------------------------------------------------------

export class OfferError extends Error {}

/**
 * Checks, inside createSale's transaction, that an offer can be used on this bill and returns
 * its rule. The offer row is locked so two tills can't both take its last use.
 */
export async function checkOffer(
  tx: postgres.TransactionSql,
  salonId: string,
  offerId: string,
  customerId: string | null,
  thisAppointmentId: string | null
): Promise<OfferRule & { id: string; name: string; code: string | null }> {
  const [o] = await tx<
    (OfferRule & {
      id: string;
      name: string;
      code: string | null;
      active: boolean;
      startsOn: string;
      endsOn: string | null;
      usageLimit: number | null;
      perClientLimit: number | null;
      newClientsOnly: boolean;
    })[]
  >`
    select o.id, o.name, o.code, o.kind, o.value, o.max_discount as "maxDiscount", o.min_bill as "minBill",
           o.applies_to as "appliesTo",
           coalesce((select array_agg(x.service_id) from offer_services x where x.offer_id = o.id), '{}') as "serviceIds",
           o.active, to_char(o.starts_on, 'YYYY-MM-DD') as "startsOn", to_char(o.ends_on, 'YYYY-MM-DD') as "endsOn",
           o.usage_limit as "usageLimit", o.per_client_limit as "perClientLimit",
           o.new_clients_only as "newClientsOnly"
    from offers o where o.id = ${offerId} and o.salon_id = ${salonId}
    for update`;
  if (!o) throw new OfferError('That offer was not found. Refresh the page.');
  const today = todayIst();
  if (!o.active) throw new OfferError(`${o.name} is paused.`);
  if (o.startsOn > today)
    throw new OfferError(
      `${o.name} starts on ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long' }).format(new Date(`${o.startsOn}T00:00:00`))}.`
    );
  if (o.endsOn && o.endsOn < today) throw new OfferError(`${o.name} has ended.`);
  if (o.usageLimit !== null) {
    const [u] = await tx<{ n: number }[]>`
      select count(*)::int as n from bills where offer_id = ${o.id} and voided_at is null`;
    if (u.n >= o.usageLimit) throw new OfferError(`${o.name} has been used up.`);
  }
  if (o.perClientLimit !== null || o.newClientsOnly) {
    const [c] = customerId
      ? await tx<{ phone: string | null }[]>`select phone from customers where id = ${customerId}`
      : [];
    if (!c?.phone)
      throw new OfferError(`${o.name} is per client. Pick the client, or add their mobile number.`);
  }
  if (o.perClientLimit !== null) {
    const [u] = await tx<{ n: number }[]>`
      select count(*)::int as n from bills
      where offer_id = ${o.id} and customer_id = ${customerId} and voided_at is null`;
    if (u.n >= o.perClientLimit)
      throw new OfferError(
        o.perClientLimit === 1
          ? `This client has already used ${o.name}.`
          : `This client has already used ${o.name} ${u.n} times, the most allowed.`
      );
  }
  if (o.newClientsOnly) {
    const [seen] = await tx`
      select 1 from bills where customer_id = ${customerId} and voided_at is null
      union all
      select 1 from appointments where customer_id = ${customerId} and status = 'COMPLETED'
        and id is distinct from ${thisAppointmentId}
      limit 1`;
    if (seen)
      throw new OfferError(`${o.name} is for new clients, and this client has visited before.`);
  }
  return o;
}
