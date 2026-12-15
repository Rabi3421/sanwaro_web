'use server';

import { redirect } from 'next/navigation';
import { sql } from '@/server/db';
import { hashPassword, hashToken } from '@/server/crypto';
import { createSession, destroyAllSessions } from '@/server/auth/session';
import { setActiveSalon } from '@/server/auth/roles';
import { audit } from '@/server/audit';
import { clientInfo } from '@/server/request';
import { passwordProblem } from '@/server/auth/password-rules';

export async function activateAccount(token: string, password: string, confirm: string) {
  const problem = passwordProblem(password);
  if (problem) return { ok: false as const, error: problem };
  if (password !== confirm) return { ok: false as const, error: 'The two passwords don’t match.' };

  const passwordHash = await hashPassword(password);
  // Mark the link used and set the password in one step, so the link works only once.
  const [row] = await sql<{ user_id: string }[]>`
    with used as (
      update auth_tokens set used_at = now()
      where token_hash = ${hashToken(token)} and purpose = 'ACTIVATE' and used_at is null and expires_at > now()
      returning user_id
    )
    update users u set password_hash = ${passwordHash}, email_verified_at = coalesce(u.email_verified_at, now()), updated_at = now()
    from used where u.id = used.user_id and u.status = 'ACTIVE'
    returning u.id as user_id`;
  if (!row)
    return {
      ok: false as const,
      error: 'This link has expired. Sign in with your mobile number instead.',
    };

  await destroyAllSessions(row.user_id);
  await createSession(row.user_id, 'password');
  const [owner] = await sql<{ salon_id: string }[]>`
    select salon_id from salon_members where user_id = ${row.user_id} and role = 'OWNER' and active order by created_at limit 1`;
  const [staff] = owner
    ? []
    : await sql<{ salon_id: string }[]>`
        select salon_id from salon_members where user_id = ${row.user_id} and role <> 'OWNER' and active
          and removed_at is null order by created_at desc limit 1`;
  if (owner) await setActiveSalon(owner.salon_id);
  else if (staff) await setActiveSalon(staff.salon_id);
  const { ip } = await clientInfo();
  await audit({
    actorId: row.user_id,
    action: 'auth.activated',
    targetType: 'user',
    targetId: row.user_id,
    salonId: owner?.salon_id ?? staff?.salon_id,
    ip,
  });
  // Admins and others land wherever their role points (the login page forwards signed-in users).
  redirect(owner ? '/partner/dashboard?welcome=1' : staff ? '/staff?welcome=1' : '/login');
}
