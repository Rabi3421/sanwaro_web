import type { Metadata } from 'next';
import Link from 'next/link';
import { sql } from '@/server/db';
import { hashToken } from '@/server/crypto';
import { maskPhone } from '@/server/phone';
import ActivateForm from './ActivateForm';

export const metadata: Metadata = { title: 'Activate your account' };

export default async function ActivatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [row] = await sql<
    { name: string | null; email: string | null; phone: string; salon: string | null }[]
  >`
    select u.name, u.email, u.phone,
      (select s.name from salon_members m join salons s on s.id = m.salon_id
        where m.user_id = u.id and m.role = 'OWNER' order by m.created_at limit 1) as salon
    from auth_tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hashToken(token)} and t.purpose = 'ACTIVATE'
      and t.used_at is null and t.expires_at > now() and u.status = 'ACTIVE'`;

  if (!row) {
    return (
      <>
        <h1 className="font-display text-3xl font-semibold text-foreground">
          This link has expired
        </h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          Activation links work once and expire after 48 hours. Get a new one with your email, or
          sign in with your mobile number and a one-time code.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/forgot-password?expired=1"
            className="btn-primary inline-flex h-12 items-center rounded-full px-6 text-sm"
          >
            Email me a new link
          </Link>
          <Link
            href="/login"
            className="inline-flex h-12 items-center rounded-full border border-border px-6 text-sm font-bold text-foreground hover:bg-muted"
          >
            Sign in with mobile
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-wider text-primary">Approved</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        {row.salon ? `${row.salon} is live on Sanwaro` : 'Activate your account'}
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Hi {row.name ?? 'there'}, set a password to open your salon dashboard.
      </p>
      <dl className="mt-6 grid grid-cols-[auto,1fr] gap-x-6 gap-y-2 rounded-2xl bg-muted px-5 py-4 text-sm">
        <dt className="text-muted-foreground">Login ID</dt>
        <dd className="font-semibold text-foreground">{row.email}</dd>
        <dt className="text-muted-foreground">Mobile</dt>
        <dd className="font-semibold text-foreground">{maskPhone(row.phone)}</dd>
      </dl>
      <ActivateForm token={token} />
    </>
  );
}
