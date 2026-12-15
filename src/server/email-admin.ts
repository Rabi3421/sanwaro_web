import 'server-only';
import { sql } from './db';
import { emailProvider } from './notify';

export interface EmailRow {
  id: string;
  to: string;
  subject: string;
  kind: string;
  status: 'SENT' | 'FAILED' | 'LOGGED';
  provider: string | null;
  error: string | null;
  createdAt: Date;
  applicationId: string | null;
}

const cols = sql`id, to_email as "to", subject, kind, status, provider, error,
  created_at as "createdAt", application_id as "applicationId"`;

export async function listEmails(filter: 'all' | 'failed' = 'all', limit = 100) {
  return sql<EmailRow[]>`
    select ${cols} from email_log
    ${filter === 'failed' ? sql`where status = 'FAILED'` : sql``}
    order by created_at desc limit ${limit}`;
}

export async function applicationEmails(applicationId: string) {
  return sql<EmailRow[]>`
    select ${cols} from email_log where application_id = ${applicationId}
      and kind <> 'APPLICATION_ALERT'
    order by created_at desc limit 30`;
}

export async function emailBody(id: string) {
  const [r] = await sql<{ html: string | null; text: string; subject: string; to: string }[]>`
    select html_body as html, text_body as text, subject, to_email as "to" from email_log where id = ${id}`;
  return r ?? null;
}

export async function emailStats() {
  const [r] = await sql<{ sent: number; failed: number; logged: number }[]>`
    select count(*) filter (where status = 'SENT')::int as sent,
           count(*) filter (where status = 'FAILED')::int as failed,
           count(*) filter (where status = 'LOGGED')::int as logged
    from email_log where created_at > now() - interval '7 days'`;
  const p = emailProvider();
  return { ...r, provider: p.name, from: p.from, host: p.host };
}

/** Has the owner of an approved application set a password / signed in yet? */
export async function ownerAccountState(applicationId: string) {
  const [r] = await sql<
    {
      email: string | null;
      hasPassword: boolean;
      lastLoginAt: Date | null;
      linkValidUntil: Date | null;
    }[]
  >`
    select u.email, u.password_hash is not null as "hasPassword", u.last_login_at as "lastLoginAt",
      (select max(t.expires_at) from auth_tokens t where t.user_id = u.id and t.purpose = 'ACTIVATE'
         and t.used_at is null and t.expires_at > now()) as "linkValidUntil"
    from salon_applications a join users u on u.id = a.applicant_user_id
    where a.id = ${applicationId}`;
  return r ?? null;
}

export async function pendingApplications() {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from salon_applications where status in ('SUBMITTED', 'IN_REVIEW')`;
  return r.n;
}
