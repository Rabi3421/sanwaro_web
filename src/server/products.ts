import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { PRODUCT_UNITS, PRODUCT_USES, STOCK_ACTIONS, qtyUnit } from '@/lib/products';

/**
 * Products and stock. Stock never changes by editing a product: every change is a row in
 * stock_moves (received, sold, used, damaged, counted, returned) with the stock after it.
 */

export interface Product {
  id: string;
  name: string;
  brand: string | null;
  sku: string | null;
  category: string | null;
  use: (typeof PRODUCT_USES)[number]['value'];
  unit: string;
  price: number;
  mrp: number | null;
  cost: number | null;
  stock: number;
  reorderLevel: number;
  active: boolean;
  sold30: number;
  everSold: boolean;
}

export type ProductResult =
  { ok: true; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .transform((v) => v || null)
    .nullable()
    .default(null);
const money = (label: string) =>
  z
    .number({ message: `Enter the ${label}` })
    .int('Whole rupees only')
    .min(0, 'Can’t be negative')
    .max(200000, 'That looks too high');

const productInput = z
  .object({
    name: z.string().trim().min(2, 'Enter the product name').max(80, 'Keep it under 80 characters'),
    brand: optText(40),
    sku: optText(40),
    category: optText(40),
    use: z.enum(PRODUCT_USES.map((u) => u.value) as ['RETAIL', 'PROFESSIONAL', 'BOTH']),
    unit: z.enum(PRODUCT_UNITS as unknown as [string, ...string[]]),
    price: money('selling price'),
    mrp: money('MRP').nullable().default(null),
    cost: money('cost').nullable().default(null),
    reorderLevel: z.number().int().min(0, 'Can’t be negative').max(100000).default(0),
    /** Only when adding: how many are on the shelf today. */
    openingStock: z.number().int().min(0, 'Can’t be negative').max(100000).default(0),
  })
  .refine((d) => d.mrp === null || d.mrp >= d.price, {
    message: 'MRP can’t be lower than your price',
    path: ['mrp'],
  });

function parse(input: unknown) {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
    return { ok: false as const, fieldErrors };
  }
  return { ok: true as const, data: parsed.data };
}

/** Turns a unique-index clash into a message on the right field. */
function clash(e: unknown): ProductResult | null {
  const c = (e as { constraint_name?: string }).constraint_name;
  if (c === 'products_salon_sku_unique')
    return { ok: false, fieldErrors: { sku: 'Another product already has this SKU' } };
  if (c === 'products_salon_name_unique')
    return { ok: false, fieldErrors: { name: 'You already have a product with this name' } };
  return null;
}

export async function listProducts(salonId: string): Promise<Product[]> {
  return sql<Product[]>`
    select p.id, p.name, p.brand, p.sku, p.category, p.use, p.unit, p.price, p.mrp, p.cost, p.stock,
           p.reorder_level as "reorderLevel", p.active,
           coalesce((select sum(-m.change) from stock_moves m
                     where m.product_id = p.id and m.reason = 'SOLD'
                       and m.created_at > now() - interval '30 days'), 0)::int
             - coalesce((select sum(m.change) from stock_moves m
                         where m.product_id = p.id and m.reason = 'RETURNED'
                           and m.created_at > now() - interval '30 days'), 0)::int as sold30,
           exists (select 1 from bill_items i where i.product_id = p.id) as "everSold"
    from products p where p.salon_id = ${salonId}
    order by p.active desc, lower(p.name)
    limit 3000`;
}

export async function addProduct(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<ProductResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const d = p.data;
  try {
    const id = await sql.begin(async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        insert into products (salon_id, name, brand, sku, category, use, unit, price, mrp, cost, stock, reorder_level)
        values (${salonId}, ${d.name}, ${d.brand}, ${d.sku}, ${d.category}, ${d.use}, ${d.unit}, ${d.price}::int,
                ${d.mrp}, ${d.cost}, ${d.openingStock}::int, ${d.reorderLevel}::int)
        returning id`;
      if (d.openingStock > 0) {
        await tx`insert into stock_moves (salon_id, product_id, reason, change, stock_after, created_by)
                 values (${salonId}, ${row.id}, 'OPENING', ${d.openingStock}::int, ${d.openingStock}::int, ${actorId})`;
      }
      return row.id;
    });
    await audit({
      actorId,
      action: 'product.added',
      targetType: 'product',
      targetId: id,
      salonId,
      meta: d,
    });
    return { ok: true, id };
  } catch (e) {
    const r = clash(e);
    if (r) return r;
    throw e;
  }
}

/** Edits details and prices. Stock is changed with moveStock, never here. */
export async function updateProduct(
  salonId: string,
  actorId: string,
  productId: string,
  input: unknown
): Promise<ProductResult> {
  const p = parse(input);
  if (!p.ok) return p;
  const { openingStock: _ignored, ...d } = p.data;
  void _ignored;
  try {
    const rows = await sql`
      update products set name = ${d.name}, brand = ${d.brand}, sku = ${d.sku}, category = ${d.category},
        use = ${d.use}, unit = ${d.unit}, price = ${d.price}::int, mrp = ${d.mrp}, cost = ${d.cost},
        reorder_level = ${d.reorderLevel}::int, updated_at = now()
      where id = ${productId} and salon_id = ${salonId} returning id`;
    if (!rows.length) return { ok: false, error: 'This product was not found.' };
  } catch (e) {
    const r = clash(e);
    if (r) return r;
    throw e;
  }
  await audit({
    actorId,
    action: 'product.updated',
    targetType: 'product',
    targetId: productId,
    salonId,
    meta: d,
  });
  return { ok: true };
}

/** Hidden products stay on old bills but can't be sold or moved. */
export async function setProductActive(
  salonId: string,
  actorId: string,
  productId: string,
  active: boolean
): Promise<ProductResult> {
  try {
    const [row] = await sql<{ name: string }[]>`
      update products set active = ${active}, updated_at = now()
      where id = ${productId} and salon_id = ${salonId} returning name`;
    if (!row) return { ok: false, error: 'This product was not found.' };
  } catch (e) {
    if (clash(e))
      return { ok: false, error: 'Another product on your list already has this name.' };
    throw e;
  }
  await audit({
    actorId,
    action: active ? 'product.shown' : 'product.hidden',
    targetType: 'product',
    targetId: productId,
    salonId,
  });
  return { ok: true };
}

/** Only a product that was never on a bill can be deleted; others are hidden instead. */
export async function deleteProduct(
  salonId: string,
  actorId: string,
  productId: string
): Promise<ProductResult> {
  const res = await sql.begin(async (tx) => {
    const [p] = await tx<{ name: string }[]>`
      select name from products where id = ${productId} and salon_id = ${salonId} for update`;
    if (!p) return { ok: false as const, error: 'This product was not found.' };
    const [used] = await tx`select 1 from bill_items where product_id = ${productId} limit 1`;
    if (used)
      return {
        ok: false as const,
        error: 'This product is on past bills, so it can only be hidden.',
      };
    await tx`delete from stock_moves where product_id = ${productId}`;
    await tx`delete from products where id = ${productId}`;
    return { ok: true as const, name: p.name };
  });
  if (!res.ok) return res;
  await audit({
    actorId,
    action: 'product.deleted',
    targetType: 'product',
    targetId: productId,
    salonId,
    meta: { name: res.name },
  });
  return { ok: true };
}

const moveInput = z.object({
  productId: z.string().uuid(),
  action: z.enum(STOCK_ACTIONS.map((a) => a.value) as ['RECEIVED', 'USED', 'DAMAGED', 'COUNT']),
  qty: z
    .number({ message: 'Enter a quantity' })
    .int('Whole numbers only')
    .min(0, 'Can’t be negative')
    .max(100000, 'That looks too high'),
  note: z.string().trim().max(120, 'Keep the note under 120 characters').default(''),
});

export type MoveResult = { ok: true; stock: number } | { ok: false; error: string };

/**
 * Received / used in the salon / damaged take a quantity; COUNT takes the number actually on
 * the shelf and records the difference.
 */
export async function moveStock(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<MoveResult> {
  const parsed = moveInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.action !== 'COUNT' && d.qty === 0) return { ok: false, error: 'Enter a quantity.' };

  const res = await sql.begin(async (tx) => {
    const [p] = await tx<{ stock: number; active: boolean; name: string; unit: string }[]>`
      select stock, active, name, unit from products
      where id = ${d.productId} and salon_id = ${salonId} for update`;
    if (!p) return { ok: false as const, error: 'This product was not found.' };
    if (!p.active)
      return { ok: false as const, error: 'Show this product again before changing its stock.' };
    const change =
      d.action === 'RECEIVED' ? d.qty : d.action === 'COUNT' ? d.qty - p.stock : -d.qty;
    if (change === 0) return { ok: false as const, error: `The stock is already ${p.stock}.` };
    const after = p.stock + change;
    if (after < 0)
      return {
        ok: false as const,
        error: `Only ${qtyUnit(p.stock, p.unit)} in stock. If the shelf has a different number, use “Count”.`,
      };
    await tx`update products set stock = ${after}::int, updated_at = now() where id = ${d.productId}`;
    await tx`insert into stock_moves (salon_id, product_id, reason, change, stock_after, note, created_by)
             values (${salonId}, ${d.productId}, ${d.action}, ${change}::int, ${after}::int,
                     ${d.note || null}, ${actorId})`;
    return { ok: true as const, stock: after, change, name: p.name };
  });
  if (!res.ok) return res;
  await audit({
    actorId,
    action: 'product.stock',
    targetType: 'product',
    targetId: d.productId,
    salonId,
    meta: { name: res.name, reason: d.action, change: res.change, stock: res.stock, note: d.note },
  });
  return { ok: true, stock: res.stock };
}

export interface StockMove {
  id: string;
  reason: string;
  change: number;
  stockAfter: number;
  note: string | null;
  billNo: number | null;
  receiptCode: string | null;
  byName: string | null;
  at: string;
}

export async function listMoves(salonId: string, productId: string): Promise<StockMove[]> {
  const rows = await sql<(Omit<StockMove, 'at'> & { at: Date })[]>`
    select m.id, m.reason, m.change, m.stock_after as "stockAfter", m.note,
           b.bill_no as "billNo", b.receipt_code as "receiptCode", u.name as "byName", m.created_at as at
    from stock_moves m
    left join bills b on b.id = m.bill_id
    left join users u on u.id = m.created_by
    where m.salon_id = ${salonId} and m.product_id = ${productId}
    order by m.created_at desc
    limit 60`;
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}
