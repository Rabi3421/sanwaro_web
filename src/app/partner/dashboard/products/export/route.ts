import { requireMembership } from '@/server/auth/roles';
import { listProducts } from '@/server/products';
import { audit } from '@/server/audit';
import { todayIST } from '@/server/bookings';
import { PRODUCT_USES, stockState } from '@/lib/products';

/** The product list with stock, as CSV. ?view=reorder gives only what needs ordering. */
export async function GET(req: Request) {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/products');
  const reorder = new URL(req.url).searchParams.get('view') === 'reorder';
  const all = await listProducts(membership.salonId);
  const rows = all.filter(
    (p) => p.active && (!reorder || stockState(p.stock, p.reorderLevel) !== 'ok')
  );

  // Quote every cell; a leading = + - @ would make spreadsheets run it as a formula.
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const productUseLabel = (u: string) => PRODUCT_USES.find((x) => x.value === u)?.label ?? u;
  const head = [
    'Product',
    'Brand',
    'SKU',
    'Category',
    'Type',
    'Unit',
    'Price',
    'MRP',
    'Cost',
    'In stock',
    'Reorder level',
    'Suggested order',
    'Sold in 30 days',
    'Stock value at cost',
  ];
  const lines = rows.map((p) =>
    [
      p.name,
      p.brand,
      p.sku,
      p.category,
      productUseLabel(p.use),
      p.unit,
      p.price,
      p.mrp,
      p.cost,
      p.stock,
      p.reorderLevel,
      // For low or empty items: enough to reach twice the reorder level (at least 1).
      stockState(p.stock, p.reorderLevel) === 'ok' ? '' : Math.max(1, p.reorderLevel * 2 - p.stock),
      p.sold30,
      p.cost === null ? '' : p.cost * p.stock,
    ]
      .map(cell)
      .join(',')
  );

  await audit({
    actorId: user.id,
    action: 'products.exported',
    targetType: 'salon',
    targetId: membership.salonId,
    salonId: membership.salonId,
    meta: { rows: rows.length, reorder },
  });

  const name = `sanwaro-${reorder ? 'reorder-list' : 'products'}-${todayIST()}.csv`;
  return new Response('﻿' + [head.map(cell).join(','), ...lines].join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
