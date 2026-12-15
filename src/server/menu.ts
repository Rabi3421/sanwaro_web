import 'server-only';
import type postgres from 'postgres';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { serviceCategories } from '@/data/serviceCategories';

/**
 * The salon's service menu, as the owner manages it: their own categories (one level of
 * sub-categories, each with an optional photo) and services with photo, MRP and commission.
 *
 * services.category is the Sanwaro type (haircuts, facial-skin ...) used by the app and
 * public pages. It always equals the type of the service's salon category.
 */

export interface MenuCategory {
  id: string;
  parentId: string | null;
  name: string;
  type: string;
  photoId: string | null;
  position: number;
}

export interface MenuService {
  id: string;
  name: string;
  category: string;
  categoryId: string | null;
  price: number;
  mrp: number | null;
  durationMin: number;
  active: boolean;
  photoId: string | null;
  commissionPct: number | null;
  commissionFlat: number | null;
  timesBilled: number;
}

export interface Menu {
  categories: MenuCategory[];
  services: MenuService[];
}

export type MenuResult =
  { ok: true; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

type Tx = postgres.TransactionSql;

const TYPES = new Set(serviceCategories.map((c) => c.slug as string));
const typeName = (slug: string) => serviceCategories.find((c) => c.slug === slug)?.name ?? slug;

export async function listMenu(salonId: string): Promise<Menu> {
  const [categories, services] = await Promise.all([
    sql<MenuCategory[]>`
      select id, parent_id as "parentId", name, type, photo_id as "photoId", position
      from service_categories where salon_id = ${salonId}
      order by position, lower(name)`,
    sql<MenuService[]>`
      select s.id, s.name, s.category, s.category_id as "categoryId", s.price, s.mrp,
             s.duration_min as "durationMin", s.active, s.photo_id as "photoId",
             s.commission_pct::float8 as "commissionPct", s.commission_flat as "commissionFlat",
             (select count(*)::int from bill_items i join bills b on b.id = i.bill_id and b.voided_at is null
              where i.service_id = s.id) as "timesBilled"
      from services s where s.salon_id = ${salonId}
      order by s.active desc, s.position, s.price, lower(s.name)`,
  ]);
  return { categories, services };
}

/**
 * The salon's top category for a Sanwaro type, made if missing. Used when services arrive
 * without a salon category (onboarding).
 */
export async function ensureCategory(tx: Tx, salonId: string, type: string): Promise<string> {
  const [found] = await tx<{ id: string }[]>`
    select id from service_categories
    where salon_id = ${salonId} and parent_id is null and type = ${type}
    order by position limit 1`;
  if (found) return found.id;
  const [row] = await tx<{ id: string }[]>`
    insert into service_categories (salon_id, name, type, position)
    values (${salonId}, ${typeName(type)}, ${type},
            (select coalesce(max(position), 0) + 1 from service_categories where salon_id = ${salonId}))
    on conflict do nothing
    returning id`;
  if (row) return row.id;
  // A category with that name but another type exists; reuse it.
  const [same] = await tx<{ id: string }[]>`
    select id from service_categories
    where salon_id = ${salonId} and parent_id is null and lower(name) = lower(${typeName(type)})`;
  return same.id;
}

/** A photo must be the one already there, or one this owner uploaded (public). */
async function photoAllowed(actorId: string, photoId: string | null, current: string | null) {
  if (!photoId || photoId === current) return true;
  const [row] = await sql`
    select 1 from uploads where id = ${photoId} and owner_user_id = ${actorId} and not is_private`;
  return !!row;
}

function fieldErrorsOf(issues: z.ZodIssue[]) {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
  return fieldErrors;
}

// ---- categories ------------------------------------------------------------------------

const categoryInput = z.object({
  name: z.string().trim().min(2, 'Name the category').max(40, 'Keep it under 40 characters'),
  parentId: z.string().uuid().nullable().default(null),
  type: z.string().default(''),
  photoId: z.string().uuid().nullable().default(null),
});

function nameClash(e: unknown): MenuResult | null {
  if ((e as { constraint_name?: string }).constraint_name === 'service_categories_name_unique')
    return { ok: false, fieldErrors: { name: 'You already have a category with this name here' } };
  return null;
}

async function checkCategory(
  salonId: string,
  actorId: string,
  d: z.infer<typeof categoryInput>,
  self: { id: string; photoId: string | null } | null
): Promise<{ type?: string; error?: Record<string, string> }> {
  let type = d.type;
  if (d.parentId) {
    if (self && d.parentId === self.id)
      return { error: { parentId: 'A category can’t sit inside itself' } };
    const [parent] = await sql<{ type: string; parent_id: string | null }[]>`
      select type, parent_id from service_categories where id = ${d.parentId} and salon_id = ${salonId}`;
    if (!parent) return { error: { parentId: 'Pick a category' } };
    if (parent.parent_id) return { error: { parentId: 'Sub-categories can’t have their own' } };
    if (self) {
      const [kids] =
        await sql`select 1 from service_categories where parent_id = ${self.id} limit 1`;
      if (kids)
        return { error: { parentId: 'This category has sub-categories, so it must stay on top' } };
    }
    type = parent.type;
  } else if (!TYPES.has(type)) {
    return { error: { type: 'Pick where it shows in the Sanwaro app' } };
  }
  if (!(await photoAllowed(actorId, d.photoId, self?.photoId ?? null)))
    return { error: { photoId: 'Upload the photo again' } };
  return { type };
}

export async function addCategory(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<MenuResult> {
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error.issues) };
  const d = parsed.data;
  const c = await checkCategory(salonId, actorId, d, null);
  if (c.error) return { ok: false, fieldErrors: c.error };
  try {
    const [row] = await sql<{ id: string }[]>`
      insert into service_categories (salon_id, parent_id, name, type, photo_id, position)
      values (${salonId}, ${d.parentId}, ${d.name}, ${c.type!}, ${d.photoId},
              (select coalesce(max(position), 0) + 1 from service_categories
               where salon_id = ${salonId} and parent_id is not distinct from ${d.parentId}::uuid))
      returning id`;
    await audit({
      actorId,
      action: 'category.added',
      targetType: 'service_category',
      targetId: row.id,
      salonId,
      meta: { name: d.name, parentId: d.parentId, type: c.type },
    });
    return { ok: true, id: row.id };
  } catch (e) {
    const r = nameClash(e);
    if (r) return r;
    throw e;
  }
}

/** Changing a top category's type moves its sub-categories and services with it. */
export async function updateCategory(
  salonId: string,
  actorId: string,
  id: string,
  input: unknown
): Promise<MenuResult> {
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error.issues) };
  const d = parsed.data;
  const [self] = await sql<{ id: string; photoId: string | null; parentId: string | null }[]>`
    select id, photo_id as "photoId", parent_id as "parentId"
    from service_categories where id = ${id} and salon_id = ${salonId}`;
  if (!self) return { ok: false, error: 'This category was not found.' };
  const c = await checkCategory(salonId, actorId, d, self);
  if (c.error) return { ok: false, fieldErrors: c.error };
  try {
    await sql.begin(async (tx) => {
      const moved = self.parentId !== d.parentId;
      await tx`
        update service_categories set name = ${d.name}, parent_id = ${d.parentId}, type = ${c.type!},
          photo_id = ${d.photoId}, updated_at = now(),
          position = case when ${moved} then
            (select coalesce(max(position), 0) + 1 from service_categories
             where salon_id = ${salonId} and parent_id is not distinct from ${d.parentId}::uuid)
            else position end
        where id = ${id}`;
      await tx`update service_categories set type = ${c.type!}, updated_at = now() where parent_id = ${id}`;
      await tx`
        update services set category = ${c.type!}, updated_at = now()
        where salon_id = ${salonId}
          and category_id in (select ${id}::uuid union select id from service_categories where parent_id = ${id})`;
    });
  } catch (e) {
    const r = nameClash(e);
    if (r) return r;
    throw e;
  }
  await audit({
    actorId,
    action: 'category.updated',
    targetType: 'service_category',
    targetId: id,
    salonId,
    meta: { name: d.name, parentId: d.parentId, type: c.type },
  });
  return { ok: true };
}

/** Only an empty category (no services, hidden ones included, and no sub-categories). */
export async function deleteCategory(
  salonId: string,
  actorId: string,
  id: string
): Promise<MenuResult> {
  const [use] = await sql<{ services: number; kids: number; name: string }[]>`
    select name,
           (select count(*)::int from services where category_id = c.id) as services,
           (select count(*)::int from service_categories k where k.parent_id = c.id) as kids
    from service_categories c where id = ${id} and salon_id = ${salonId}`;
  if (!use) return { ok: false, error: 'This category was not found.' };
  if (use.kids) return { ok: false, error: 'Move or delete its sub-categories first.' };
  if (use.services)
    return {
      ok: false,
      error: `Move its ${use.services === 1 ? 'service' : `${use.services} services`} (hidden ones too) to another category first.`,
    };
  await sql`delete from service_categories where id = ${id}`;
  await audit({
    actorId,
    action: 'category.deleted',
    targetType: 'service_category',
    targetId: id,
    salonId,
    meta: { name: use.name },
  });
  return { ok: true };
}

/** Moves a category one place up or down among its siblings. */
export async function moveCategory(
  salonId: string,
  id: string,
  dir: 'up' | 'down'
): Promise<MenuResult> {
  return sql.begin(async (tx) => {
    const [self] = await tx<{ parent_id: string | null }[]>`
      select parent_id from service_categories where id = ${id} and salon_id = ${salonId}`;
    if (!self) return { ok: false as const, error: 'This category was not found.' };
    const sibs = await tx<{ id: string }[]>`
      select id from service_categories
      where salon_id = ${salonId} and parent_id is not distinct from ${self.parent_id}::uuid
      order by position, lower(name) for update`;
    const ids = sibs.map((s) => s.id);
    const i = ids.indexOf(id);
    const j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= ids.length) return { ok: true as const };
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (let k = 0; k < ids.length; k++)
      await tx`update service_categories set position = ${k + 1} where id = ${ids[k]}`;
    return { ok: true as const };
  });
}

// ---- services --------------------------------------------------------------------------

const serviceInput = z
  .object({
    name: z.string().trim().min(2, 'Name the service').max(60, 'Keep it under 60 characters'),
    categoryId: z.string({ message: 'Pick a category' }).uuid('Pick a category'),
    price: z
      .number({ message: 'Enter a price' })
      .int('Whole rupees only')
      .min(0, 'Can’t be negative')
      .max(100000, 'That looks too high'),
    mrp: z.number().int('Whole rupees only').min(0).max(100000).nullable().default(null),
    durationMin: z
      .number({ message: 'Enter minutes' })
      .int()
      .min(5, 'At least 5 min')
      .max(600, 'At most 10 hours'),
    photoId: z.string().uuid().nullable().default(null),
    commission: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('STAFF') }),
        z.object({
          kind: z.literal('PCT'),
          value: z
            .number({ message: 'Enter a %' })
            .min(0, 'From 0 to 100')
            .max(100, 'From 0 to 100'),
        }),
        z.object({
          kind: z.literal('FLAT'),
          value: z
            .number({ message: 'Enter an amount' })
            .int('Whole rupees only')
            .min(0, 'Can’t be negative')
            .max(100000),
        }),
      ])
      .default({ kind: 'STAFF' }),
  })
  .refine((d) => d.mrp === null || d.mrp >= d.price, {
    message: 'MRP can’t be lower than the price',
    path: ['mrp'],
  })
  .refine((d) => d.commission.kind !== 'FLAT' || d.commission.value <= d.price, {
    message: 'Commission can’t be more than the price',
    path: ['commission.value'],
  });

async function parseService(
  salonId: string,
  actorId: string,
  input: unknown,
  current: { photoId: string | null } | null
) {
  const parsed = serviceInput.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, fieldErrors: fieldErrorsOf(parsed.error.issues) };
  const d = parsed.data;
  const [cat] = await sql<{ type: string }[]>`
    select type from service_categories where id = ${d.categoryId} and salon_id = ${salonId}`;
  if (!cat) return { ok: false as const, fieldErrors: { categoryId: 'Pick a category' } };
  if (!(await photoAllowed(actorId, d.photoId, current?.photoId ?? null)))
    return { ok: false as const, fieldErrors: { photoId: 'Upload the photo again' } };
  return {
    ok: true as const,
    data: {
      ...d,
      type: cat.type,
      pct: d.commission.kind === 'PCT' ? d.commission.value : null,
      flat: d.commission.kind === 'FLAT' ? d.commission.value : null,
    },
  };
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
  const p = await parseService(salonId, actorId, input, null);
  if (!p.ok) return p;
  const d = p.data;
  if (await nameTaken(salonId, d.name))
    return { ok: false, fieldErrors: { name: 'You already have a service with this name' } };
  const [row] = await sql<{ id: string }[]>`
    insert into services (salon_id, name, category, category_id, price, mrp, duration_min, photo_id,
                          commission_pct, commission_flat, position)
    values (${salonId}, ${d.name}, ${d.type}, ${d.categoryId}, ${d.price}::int, ${d.mrp},
            ${d.durationMin}::int, ${d.photoId}, ${d.pct}, ${d.flat},
            (select coalesce(max(position), 0) + 1 from services where category_id = ${d.categoryId}))
    returning id`;
  await audit({
    actorId,
    action: 'service.added',
    targetType: 'service',
    targetId: row.id,
    salonId,
    meta: { name: d.name, price: d.price, categoryId: d.categoryId, commission: d.commission },
  });
  return { ok: true, id: row.id };
}

/** A new price or commission applies to new bills; bills already made keep theirs. */
export async function updateService(
  salonId: string,
  actorId: string,
  serviceId: string,
  input: unknown
): Promise<MenuResult> {
  const [cur] = await sql<{ photoId: string | null }[]>`
    select photo_id as "photoId" from services where id = ${serviceId} and salon_id = ${salonId}`;
  if (!cur) return { ok: false, error: 'This service was not found.' };
  const p = await parseService(salonId, actorId, input, cur);
  if (!p.ok) return p;
  const d = p.data;
  if (await nameTaken(salonId, d.name, serviceId))
    return { ok: false, fieldErrors: { name: 'You already have a service with this name' } };
  await sql`
    update services set name = ${d.name}, category = ${d.type}, category_id = ${d.categoryId},
      price = ${d.price}::int, mrp = ${d.mrp}, duration_min = ${d.durationMin}::int,
      photo_id = ${d.photoId}, commission_pct = ${d.pct}, commission_flat = ${d.flat}, updated_at = now()
    where id = ${serviceId} and salon_id = ${salonId}`;
  await audit({
    actorId,
    action: 'service.updated',
    targetType: 'service',
    targetId: serviceId,
    salonId,
    meta: { name: d.name, price: d.price, categoryId: d.categoryId, commission: d.commission },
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
    select name from services where id = ${serviceId} and salon_id = ${salonId}`;
  if (!row) return { ok: false, error: 'This service was not found.' };
  if (active && (await nameTaken(salonId, row.name, serviceId)))
    return { ok: false, error: 'Another service on your menu already has this name.' };
  await sql`update services set active = ${active}, updated_at = now() where id = ${serviceId}`;
  await audit({
    actorId,
    action: active ? 'service.shown' : 'service.hidden',
    targetType: 'service',
    targetId: serviceId,
    salonId,
  });
  return { ok: true };
}

/** Only a service that was never on a visit or bill can be deleted; others are hidden. */
export async function deleteService(
  salonId: string,
  actorId: string,
  serviceId: string
): Promise<MenuResult> {
  const [used] = await sql`
    select 1 from appointment_services where service_id = ${serviceId}
    union all select 1 from bill_items where service_id = ${serviceId} limit 1`;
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
