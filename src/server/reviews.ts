import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';

/**
 * Client reviews. A review belongs to a bill and is written from that bill's receipt link, so
 * only someone who was billed can leave one. The owner replies; nobody can hide a review.
 */

const REVIEW_DAYS = 60;

/** What the receipt page needs to show the review box. */
export interface ReceiptReview {
  canReview: boolean;
  /** Why not, when the box is hidden. */
  reason: string | null;
  rating: number | null;
  body: string | null;
  reply: string | null;
}

export async function reviewForReceipt(code: string): Promise<ReceiptReview | null> {
  if (!/^[\w-]{8,20}$/.test(code)) return null;
  const [r] = await sql<
    {
      voided: boolean;
      old: boolean;
      rating: number | null;
      body: string | null;
      reply: string | null;
    }[]
  >`
    select (b.voided_at is not null) as voided,
           b.paid_at < now() - make_interval(days => ${REVIEW_DAYS}) as old,
           v.rating, v.body, v.reply
    from bills b left join reviews v on v.bill_id = b.id
    where b.receipt_code = ${code}`;
  if (!r) return null;
  const reason = r.voided
    ? 'This bill was cancelled.'
    : r.old
      ? `Reviews can be left within ${REVIEW_DAYS} days of a visit.`
      : null;
  return { canReview: !reason, reason, rating: r.rating, body: r.body, reply: r.reply };
}

const reviewInput = z.object({
  rating: z.number().int().min(1, 'Tap a star').max(5),
  body: z
    .string()
    .trim()
    .max(1000, 'Keep it under 1,000 characters')
    .transform((v) => v || null)
    .nullable()
    .default(null),
});

/** The client leaves (or changes) their review from the receipt link. */
export async function submitReview(code: string, input: unknown) {
  if (!/^[\w-]{8,20}$/.test(code)) return { ok: false as const, error: 'This link is not valid.' };
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const [b] = await sql<
    {
      id: string;
      salon_id: string;
      customer_id: string | null;
      voided: boolean;
      old: boolean;
      staff_id: string | null;
    }[]
  >`
    select b.id, b.salon_id, b.customer_id, (b.voided_at is not null) as voided,
           b.paid_at < now() - make_interval(days => ${REVIEW_DAYS}) as old,
           coalesce(
             (select i.staff_id from bill_items i where i.bill_id = b.id and i.staff_id is not null
              group by i.staff_id order by sum(i.total) desc limit 1),
             (select a.staff_id from appointments a where a.id = b.appointment_id)) as staff_id
    from bills b where b.receipt_code = ${code}`;
  if (!b) return { ok: false as const, error: 'This link is not valid.' };
  if (b.voided) return { ok: false as const, error: 'This bill was cancelled.' };
  if (b.old)
    return {
      ok: false as const,
      error: `Reviews can be left within ${REVIEW_DAYS} days of a visit.`,
    };
  const [row] = await sql<{ id: string; created: boolean }[]>`
    insert into reviews (salon_id, bill_id, customer_id, staff_id, rating, body)
    values (${b.salon_id}, ${b.id}, ${b.customer_id}, ${b.staff_id}, ${d.rating}, ${d.body})
    on conflict (bill_id) do update set rating = excluded.rating, body = excluded.body, updated_at = now()
    returning id, (xmax = 0) as created`;
  await audit({
    actorId: null,
    action: row.created ? 'review.created' : 'review.updated',
    targetType: 'review',
    targetId: row.id,
    salonId: b.salon_id,
    meta: { rating: d.rating },
  });
  return { ok: true as const };
}

// ---- the owner ----------------------------------------------------------------------------

export type ReviewFilter = 'all' | 'unreplied' | 'low' | 'high';

export interface OwnerReview {
  id: string;
  rating: number;
  body: string | null;
  reply: string | null;
  repliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  stylist: string | null;
  billNo: number;
  items: string[];
}

export interface ReviewSummary {
  count: number;
  avg: number;
  stars: Record<1 | 2 | 3 | 4 | 5, number>;
  unreplied: number;
  replyRate: number;
  last30: number;
  byStylist: { name: string; count: number; avg: number }[];
}

export async function reviewSummary(salonId: string): Promise<ReviewSummary> {
  const [[s], byStylist] = await Promise.all([
    sql<
      {
        count: number;
        avg: number;
        s1: number;
        s2: number;
        s3: number;
        s4: number;
        s5: number;
        unreplied: number;
        last30: number;
      }[]
    >`
      select count(*)::int as count, coalesce(round(avg(rating)::numeric, 1), 0)::float8 as avg,
             count(*) filter (where rating = 1)::int as s1, count(*) filter (where rating = 2)::int as s2,
             count(*) filter (where rating = 3)::int as s3, count(*) filter (where rating = 4)::int as s4,
             count(*) filter (where rating = 5)::int as s5,
             count(*) filter (where reply is null)::int as unreplied,
             count(*) filter (where created_at > now() - interval '30 days')::int as last30
      from reviews where salon_id = ${salonId}`,
    sql<{ name: string; count: number; avg: number }[]>`
      select coalesce(m.display_name, u.name, 'Stylist') as name, count(*)::int as count,
             round(avg(v.rating)::numeric, 1)::float8 as avg
      from reviews v join users u on u.id = v.staff_id
      left join salon_members m on m.salon_id = v.salon_id and m.user_id = v.staff_id
      where v.salon_id = ${salonId}
      group by 1 order by avg desc, count desc`,
  ]);
  return {
    count: s.count,
    avg: s.avg,
    stars: { 1: s.s1, 2: s.s2, 3: s.s3, 4: s.s4, 5: s.s5 },
    unreplied: s.unreplied,
    replyRate: s.count ? Math.round(((s.count - s.unreplied) * 100) / s.count) : 0,
    last30: s.last30,
    byStylist,
  };
}

export async function listReviews(salonId: string, filter: ReviewFilter): Promise<OwnerReview[]> {
  const cond =
    filter === 'unreplied'
      ? sql`and v.reply is null`
      : filter === 'low'
        ? sql`and v.rating <= 3`
        : filter === 'high'
          ? sql`and v.rating >= 4`
          : sql``;
  return sql<OwnerReview[]>`
    select v.id, v.rating, v.body, v.reply, v.replied_at as "repliedAt", v.created_at as "createdAt",
           v.updated_at as "updatedAt", v.customer_id as "customerId",
           coalesce(nullif(c.name, 'Walk-in'), 'A client') as "customerName", c.phone as "customerPhone",
           coalesce(m.display_name, u.name) as stylist, b.bill_no as "billNo",
           coalesce((select array_agg(i.name order by i.position) from bill_items i where i.bill_id = b.id), '{}') as items
    from reviews v
    join bills b on b.id = v.bill_id
    left join customers c on c.id = v.customer_id
    left join users u on u.id = v.staff_id
    left join salon_members m on m.salon_id = v.salon_id and m.user_id = v.staff_id
    where v.salon_id = ${salonId} ${cond}
    order by (v.reply is null) desc, v.created_at desc
    limit 200`;
}

/** The owner writes, edits or (with empty text) removes their reply. */
export async function replyToReview(salonId: string, actorId: string, id: string, text: string) {
  const reply = String(text ?? '').trim();
  if (reply.length > 1000) return { ok: false as const, error: 'Keep it under 1,000 characters.' };
  const [row] = await sql<{ id: string }[]>`
    update reviews set reply = ${reply || null}, replied_at = ${reply ? sql`now()` : null},
           replied_by = ${reply ? actorId : null}, updated_at = now()
    where id = ${id} and salon_id = ${salonId}
    returning id`;
  if (!row) return { ok: false as const, error: 'This review was not found.' };
  await audit({
    actorId,
    action: reply ? 'review.replied' : 'review.reply_removed',
    targetType: 'review',
    targetId: id,
    salonId,
  });
  return { ok: true as const };
}

// ---- the public salon page -------------------------------------------------------------------

export interface PublicReview {
  id: string;
  rating: number;
  body: string | null;
  reply: string | null;
  name: string;
  createdAt: Date;
}

export async function publicReviews(salonId: string) {
  const [[s], rows] = await Promise.all([
    sql<{ count: number; avg: number }[]>`
      select count(*)::int as count, coalesce(round(avg(rating)::numeric, 1), 0)::float8 as avg
      from reviews where salon_id = ${salonId}`,
    // First name and initial only: "Priya S."
    sql<PublicReview[]>`
      select v.id, v.rating, v.body, v.reply, v.created_at as "createdAt",
             coalesce(nullif(trim(split_part(nullif(c.name, 'Walk-in'), ' ', 1)
                      || coalesce(' ' || left(nullif(split_part(c.name, ' ', 2), ''), 1) || '.', '')), ''),
                      'A client') as name
      from reviews v left join customers c on c.id = v.customer_id
      where v.salon_id = ${salonId}
      order by (v.body is not null) desc, v.created_at desc
      limit 10`,
  ]);
  return { count: s.count, avg: s.avg, reviews: rows };
}
