import 'server-only';
import { sql } from '../db';
import { audit } from '../audit';
import { hashPassword, hashToken, randomToken } from '../crypto';
import { mailPasswordReset, RESET_MINUTES } from '../onboarding-mail';
import { passwordProblem } from './password-rules';

/**
 * "Forgot password": a one-time link by email. Also how an owner whose activation link
 * expired sets their first password. The answer is the same whether or not the email has an
 * account, so it can't be used to find out who is on Sanwaro.
 */

const PER_EMAIL_HOUR = 3;
const PER_IP_HOUR = 10;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type ResetRequest = { ok: true } | { ok: false; error: string };

export async function requestPasswordReset(raw: string, ip: string | null): Promise<ResetRequest> {
  const email = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!EMAIL.test(email) || email.length > 200)
    return { ok: false, error: 'Enter the email you sign in with.' };

  const [{ byEmail, byIp }] = await sql<{ byEmail: number; byIp: number }[]>`
    select count(*) filter (where target_id = ${email})::int as "byEmail",
           count(*) filter (where ${ip}::text is not null and ip = ${ip})::int as "byIp"
    from audit_log
    where action = 'auth.reset_requested' and created_at > now() - interval '1 hour'`;
  if (byIp >= PER_IP_HOUR) return { ok: false, error: 'Too many requests. Try again in an hour.' };
  await audit({
    actorId: null,
    action: 'auth.reset_requested',
    targetType: 'email',
    targetId: email,
    ip: ip ?? undefined,
  });
  // Quietly stop after a few emails to the same address.
  if (byEmail >= PER_EMAIL_HOUR) return { ok: true };

  const [u] = await sql<{ id: string; email: string; name: string | null }[]>`
    select id, email, name from users where lower(email) = ${email} and status = 'ACTIVE'`;
  if (!u) return { ok: true };

  const token = randomToken();
  await sql.begin(async (tx) => {
    await tx`update auth_tokens set used_at = now()
             where user_id = ${u.id} and purpose = 'RESET_PASSWORD' and used_at is null`;
    await tx`insert into auth_tokens (user_id, purpose, token_hash, expires_at)
             values (${u.id}, 'RESET_PASSWORD', ${hashToken(token)},
                     now() + make_interval(mins => ${RESET_MINUTES}::int))`;
  });
  await mailPasswordReset({ userId: u.id, email: u.email, name: u.name }, token);
  return { ok: true };
}

/** Who a reset link is for, while it still works. */
export async function resetLinkInfo(token: string) {
  const [row] = await sql<{ email: string; name: string | null }[]>`
    select u.email, u.name from auth_tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hashToken(token)} and t.purpose = 'RESET_PASSWORD'
      and t.used_at is null and t.expires_at > now() and u.status = 'ACTIVE'`;
  return row ?? null;
}

/**
 * Sets the new password and uses up the link (and any unused activation link). Every
 * existing session is signed out. Returns the user to sign in.
 */
export async function resetPassword(
  token: string,
  password: string,
  confirm: string
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };
  if (password !== confirm) return { ok: false, error: 'The two passwords don’t match.' };
  const passwordHash = await hashPassword(password);
  const [row] = await sql<{ user_id: string }[]>`
    with used as (
      update auth_tokens set used_at = now()
      where token_hash = ${hashToken(token)} and purpose = 'RESET_PASSWORD' and used_at is null
        and expires_at > now()
      returning user_id
    )
    update users u set password_hash = ${passwordHash},
      email_verified_at = coalesce(u.email_verified_at, now()), updated_at = now()
    from used where u.id = used.user_id and u.status = 'ACTIVE'
    returning u.id as user_id`;
  if (!row) return { ok: false, error: 'This link has expired. Ask for a new one.' };
  await sql`update auth_tokens set used_at = now()
            where user_id = ${row.user_id} and purpose = 'ACTIVATE' and used_at is null`;
  await sql`delete from sessions where user_id = ${row.user_id}`;
  await audit({
    actorId: row.user_id,
    action: 'auth.password_reset',
    targetType: 'user',
    targetId: row.user_id,
  });
  return { ok: true, userId: row.user_id };
}
