import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/server/auth/session';
import { sql } from '@/server/db';

export const metadata: Metadata = { title: 'Salon paused' };

/** Where members of a suspended salon land instead of the dashboard. */
export default async function SalonPausedPage() {
  const user = await requireUser('/salon-paused');
  const rows = await sql<
    { name: string; role: string; reason: string | null; at: Date | null; others: number }[]
  >`
    select s.name, m.role, s.suspended_reason as reason, s.suspended_at as at,
           (select count(*)::int from salon_members m2 join salons s2 on s2.id = m2.salon_id
             where m2.user_id = ${user.id} and m2.active and m2.removed_at is null
               and s2.status <> 'SUSPENDED') as others
    from salon_members m join salons s on s.id = m.salon_id
    where m.user_id = ${user.id} and m.active and m.removed_at is null and s.status = 'SUSPENDED'
    order by s.suspended_at desc`;
  if (rows.length === 0) redirect('/login');

  const date = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat('en-IN', {
          day: 'numeric',
          month: 'long',
          timeZone: 'Asia/Kolkata',
        }).format(d)
      : null;

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-wider text-warning-foreground">
        Paused
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        {rows.length === 1 ? `${rows[0].name} is paused` : 'Your salons are paused'}
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Sanwaro has paused {rows.length === 1 ? 'this salon' : 'these salons'}. The dashboard, queue
        and billing are closed, and customers can’t find the salon, until it is reactivated. Past
        bills and receipts are kept safe.
      </p>

      <ul className="mt-6 space-y-3">
        {rows.map((r) => (
          <li key={r.name} className="rounded-2xl border border-border bg-card p-4">
            <p className="font-bold text-foreground">{r.name}</p>
            {date(r.at) && <p className="text-sm text-muted-foreground">Since {date(r.at)}</p>}
            {r.role === 'OWNER' && r.reason && (
              <p className="mt-2 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning-foreground">
                <span className="font-semibold">Reason:</span> {r.reason}
              </p>
            )}
          </li>
        ))}
      </ul>

      <p className="mt-6 text-sm text-muted-foreground">
        {rows.some((r) => r.role === 'OWNER')
          ? 'To sort this out, reply to the message we sent you or contact Sanwaro support.'
          : 'Please speak to your salon owner.'}
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-border pt-6 text-sm font-semibold">
        {rows[0].others > 0 && (
          <Link href="/choose" className="text-primary hover:text-primary-dark">
            Go to your other salon
          </Link>
        )}
        <Link href="/" className="text-primary hover:text-primary-dark">
          Continue as customer
        </Link>
        <form action="/logout" method="post">
          <button className="text-muted-foreground hover:text-foreground">Sign out</button>
        </form>
      </div>
    </>
  );
}
