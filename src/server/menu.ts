import 'server-only';
import { sql } from './db';
import { audit } from './audit';
import { serviceItem } from '@/lib/onboarding';
import { serviceCategories } from '@/data/serviceCategories';

/** The salon's service menu, as the owner manages it. */

export interface MenuService {
  id: string;
  name: string;
  category: string;
  price: number;
  durationMin: number;
  active: boolean;
  timesBilled: number;
}

export type MenuResult =
  { ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

const CATEGORY_SLUGS = new Set(serviceCategories.map((c) => c.slug as string));

export async function listMenu(salonId: string): Promise<MenuService[]> {
  return sql<MenuService[]>`
    select s.id, s.name, s.category, s.price, s.duration_min as "durationMin", s.active,
           (select count(*)::int from appointment_services x
            join bills b on b.appointment_id = x.appointment_id and b.voided_at is null
            where x.service_id = s.id) as "timesBilled"
    from services s where s.salon_id = ${salonId}
    order by s.active desc, s.category, s.price, lower(s.name)`;
}

function parse(input: unknown) {
  const parsed = serviceItem.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
    return { ok: false as const, fieldErrors };
  }
  if (!CATEGORY_SLUGS.has(parsed.data.category))
    return { ok: false as const, fieldErrors: { category: 'Pick a category' } };
  return { ok: true as const, data: parsed.data };
}

async function nameTaken(salonId: string, name: string, exceptId?: string) {
  const [row] = await sql`
    select 1 from services where salon_id = ${salonId} and active and lower(name) = lower(${name})
      and (${exceptId ?? null}::uuid is null or id <> ${exceptId ?? null}::uuid)`;
  return !!row;
}

export async function addService(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<MenuResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const d = p.data;
  if (await nameTaken(salonId, d.name))
    return { ok: false, fieldErrors: { name: 'You already have a service with this name' } };
  const [row] = await sql<{ id: string }[]>`
    insert into services (salon_id, name, category, price, duration_min)
    values (${salonId}, ${d.name}, ${d.category}, ${d.price}::int, ${d.durationMin}::int) returning id`;
  await audit({
    actorId,
    action: 'service.added',
    targetType: 'service',
    targetId: row.id,
    salonId,
    meta: d,
  });
  return { ok: true };
}

/** A new price applies to new visits; bills already made keep what was charged. */
export async function updateService(
  salonId: string,
  actorId: string,
  serviceId: string,
  input: unknown
): Promise<MenuResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const d = p.data;
  if (await nameTaken(salonId, d.name, serviceId))
    return { ok: false, fieldErrors: { name: 'You already have a service with this name' } };
  const rows = await sql`
    update services set name = ${d.name}, category = ${d.category}, price = ${d.price}::int,
      duration_min = ${d.durationMin}::int, updated_at = now()
    where id = ${serviceId} and salon_id = ${salonId} returning id`;
  if (!rows.length) return { ok: false, error: 'This service was not found.' };
  await audit({
    actorId,
    action: 'service.updated',
    targetType: 'service',
    targetId: serviceId,
    salonId,
    meta: d,
  });
  return { ok: true };
}

/** Hidden services stay on old bills and receipts but can't be picked for new visits. */
export async function setServiceActive(
  salonId: string,
  actorId: string,
  serviceId: string,
  active: boolean
): Promise<MenuResult> {
  if (!active) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from services where salon_id = ${salonId} and active and id <> ${serviceId}`;
    if (n === 0) return { ok: false, error: 'Keep at least one service on your menu.' };
  }
  const [row] = await sql<{ name: string }[]>`
    update services set active = ${active}, updated_at = now()
    where id = ${serviceId} and salon_id = ${salonId} returning name`;
  if (!row) return { ok: false, error: 'This service was not found.' };
  if (active && (await nameTaken(salonId, row.name, serviceId))) {
    await sql`update services set active = false where id = ${serviceId}`;
    return { ok: false, error: 'Another service on your menu already has this name.' };
  }
  await audit({
    actorId,
    action: active ? 'service.shown' : 'service.hidden',
    targetType: 'service',
    targetId: serviceId,
    salonId,
  });
  return { ok: true };
}

/** Only a service that was never used on a visit can be deleted; others are hidden instead. */
export async function deleteService(
  salonId: string,
  actorId: string,
  serviceId: string
): Promise<MenuResult> {
  const [used] =
    await sql`select 1 from appointment_services where service_id = ${serviceId} limit 1`;
  if (used)
    return { ok: false, error: 'This service is on past visits, so it can only be hidden.' };
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from services where salon_id = ${salonId} and active and id <> ${serviceId}`;
  if (n === 0) return { ok: false, error: 'Keep at least one service on your menu.' };
  const [row] = await sql<{ name: string }[]>`
    delete from services where id = ${serviceId} and salon_id = ${salonId} returning name`;
  if (!row) return { ok: false, error: 'This service was not found.' };
  await audit({
    actorId,
    action: 'service.deleted',
    targetType: 'service',
    targetId: serviceId,
    salonId,
    meta: { name: row.name },
  });
  return { ok: true };
}
