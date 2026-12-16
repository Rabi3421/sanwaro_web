import { clampFrom, getEntitlements, historyFloor } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { listBills, parseBillFilters } from '@/server/bill-list';
import { audit } from '@/server/audit';
import { todayIST } from '@/server/bookings';

/** Bills as CSV for the owner's accountant. Same filters as the Billing page, up to 5,000 rows. */
export async function GET(req: Request) {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/billing');
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const f = parseBillFilters(sp);
  // Basic: only the last 7 days of bills, in the list and in the CSV.
  const ent = await getEntitlements(membership.salonId);
  const floor = historyFloor(ent, todayIST());
  f.from = clampFrom(f.from, floor);
  if (floor && f.to && f.to < floor) f.to = floor;
  const { rows } = await listBills(membership.salonId, f, 1, 5000);

  // Quote every cell; a leading = + - @ would make spreadsheets run it as a formula.
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const ist = (d: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);

  const status = (r: (typeof rows)[number]) =>
    r.voided ? 'VOID' : r.status === 'PAID' ? 'PAID' : r.status === 'PARTIAL' ? 'PART PAID' : 'DUE';
  const head = [
    'Bill no',
    'Date and time',
    'Customer',
    'Phone',
    'Stylist',
    'Items',
    'Subtotal',
    'Discount',
    'Offer',
    'Offer discount',
    'Points used',
    'Total',
    'GST included',
    'GSTIN',
    'Tip',
    'Paid',
    'Balance',
    'Payments',
    'Commission',
    'Status',
    'Void reason',
  ];
  const lines = rows.map((r) =>
    [
      r.billNo,
      ist(r.paidAt),
      r.customerName ?? 'Walk-in',
      r.customerPhone,
      r.stylistName,
      r.lines.map((l) => (l.qty > 1 ? `${l.name} x${l.qty}` : l.name)).join('; '),
      r.subtotal,
      r.discount,
      r.offer,
      r.offerDiscount,
      r.pointsUsed,
      r.total,
      r.tax,
      r.gstin,
      r.tip,
      r.paid,
      r.voided ? 0 : r.balance,
      r.payments.map((p) => `${p.mode} ${p.amount}`).join('; '),
      r.commission,
      status(r),
      r.voidReason,
    ]
      .map(cell)
      .join(',')
  );

  await audit({
    actorId: user.id,
    action: 'bills.exported',
    targetType: 'salon',
    targetId: membership.salonId,
    salonId: membership.salonId,
    meta: { rows: rows.length },
  });

  const name = `sanwaro-bills-${f.from ?? 'all'}-to-${f.to ?? todayIST()}.csv`;
  return new Response('﻿' + [head.map(cell).join(','), ...lines].join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
