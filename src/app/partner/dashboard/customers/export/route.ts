import { requireMembership } from '@/server/auth/roles';
import { listCustomers, parseCustomerFilters } from '@/server/customers';
import { audit } from '@/server/audit';
import { todayIST } from '@/server/bookings';
import { SEGMENTS, STAGE_LABEL } from '@/lib/clients';

/** Clients as CSV, with the same segment, search and sort as the Clients page. */
export async function GET(req: Request) {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/customers');
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const f = { ...parseCustomerFilters(sp), page: 1 };
  const { rows } = await listCustomers(membership.salonId, f, 10000);

  // Quote every cell; a leading = + - @ would make spreadsheets run it as a formula.
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const day = (d: Date | null) =>
    d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d) : '';
  const head = [
    'Name',
    'Mobile',
    'Group',
    'VIP',
    'Visits',
    'Lifetime spend',
    'First visit',
    'Last visit',
    'No-shows',
    'Blocked',
  ];
  const lines = rows.map((r) =>
    [
      r.name,
      // Mobile without the leading +, so spreadsheets keep it as text-like digits.
      r.phone.replace(/^\+/, ''),
      STAGE_LABEL[r.stage],
      r.vip ? 'Yes' : '',
      r.visits,
      r.spent,
      day(r.firstVisitAt),
      day(r.lastVisitAt),
      r.noShows,
      r.blocked ? 'Yes' : '',
    ]
      .map(cell)
      .join(',')
  );

  await audit({
    actorId: user.id,
    action: 'customers.exported',
    targetType: 'salon',
    targetId: membership.salonId,
    salonId: membership.salonId,
    meta: { rows: rows.length, segment: f.view === 'blocked' ? 'blocked' : f.segment },
  });

  const group =
    f.view === 'blocked'
      ? 'blocked'
      : f.segment === 'all'
        ? 'all'
        : SEGMENTS.find((s) => s.key === f.segment)!.key;
  const name = `sanwaro-clients-${group}-${todayIST()}.csv`;
  return new Response('﻿' + [head.map(cell).join(','), ...lines].join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
