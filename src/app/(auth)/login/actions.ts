'use server';

import { redirect } from 'next/navigation';
import { sql } from '@/server/db';
import { normalizeIndianPhone } from '@/server/phone';
import { requestOtp, verifyOtp } from '@/server/auth/otp';
import { createSession, getCurrentUser } from '@/server/auth/session';
import { landingPath } from '@/server/auth/roles';
import { verifyPassword } from '@/server/crypto';
import { audit } from '@/server/audit';
import { clientInfo } from '@/server/request';

export type ActionResult =
  { ok: false; error: string } | { ok: true; devCode?: string; phone?: string };

export async function sendLoginCode(rawPhone: string): Promise<ActionResult> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  const { ip } = await clientInfo();
  const res = await requestOtp(phone, 'LOGIN', ip);
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, phone, devCode: res.devCode };
}

export async function verifyLoginCode(
  rawPhone: string,
  code: string,
  next?: string
): Promise<ActionResult> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  const check = await verifyOtp(phone, 'LOGIN', code.trim());
  if (!check.ok) return check;

  // First login creates the account. Everyone starts as a customer.
  const [user] = await sql<{ id: string; status: string; created: boolean }[]>`
    insert into users (phone, phone_verified_at) values (${phone}, now())
    on conflict (phone) do update set phone_verified_at = coalesce(users.phone_verified_at, now())
    returning id, status, (xmax = 0) as created`;

  const { ip } = await clientInfo();
  if (user.status !== 'ACTIVE') {
    await audit({
      actorId: user.id,
      action: 'auth.login_blocked',
      targetType: 'user',
      targetId: user.id,
      ip,
    });
    return { ok: false, error: 'This account is suspended. Contact Sanwaro support.' };
  }
  await createSession(user.id, 'otp');
  await audit({
    actorId: user.id,
    action: user.created ? 'auth.signup_otp' : 'auth.login_otp',
    targetType: 'user',
    targetId: user.id,
    ip,
  });

  const me = await getCurrentUserAfterLogin(user.id);
  redirect(await landingPath(me, next));
}

const MAX_FAILED = 8;

export async function passwordLogin(
  identifier: string,
  secret: string,
  next?: string
): Promise<ActionResult> {
  const id = identifier.trim();
  const key = id.toLowerCase();
  if (!id || !secret) return { ok: false, error: 'Enter your login ID and password.' };
  const { ip } = await clientInfo();

  const [{ failed }] = await sql<{ failed: number }[]>`
    select count(*)::int as failed from audit_log
    where action = 'auth.login_failed' and target_id = ${key} and created_at > now() - interval '15 minutes'`;
  if (failed >= MAX_FAILED) {
    return {
      ok: false,
      error: 'Too many wrong tries. Wait 15 minutes or sign in with your phone.',
    };
  }

  let userId: string | null = null;
  const method = id.includes('@') ? 'password' : 'pin';
  if (id.includes('@')) {
    const [u] = await sql<{ id: string; password_hash: string | null; status: string }[]>`
      select id, password_hash, status from users where lower(email) = ${key}`;
    if (u && u.status === 'ACTIVE' && (await verifyPassword(secret, u.password_hash)))
      userId = u.id;
  } else {
    // Staff ID + PIN backup login.
    const [m] = await sql<{ user_id: string; pin_hash: string | null }[]>`
      select m.user_id, m.pin_hash from salon_members m join users u on u.id = m.user_id
      where upper(m.staff_code) = upper(${id}) and m.active and m.removed_at is null and u.status = 'ACTIVE'`;
    if (m && (await verifyPassword(secret, m.pin_hash))) userId = m.user_id;
  }

  if (!userId) {
    await audit({
      actorId: null,
      action: 'auth.login_failed',
      targetType: 'login',
      targetId: key,
      ip,
    });
    return { ok: false, error: 'That login ID and password don’t match.' };
  }

  await createSession(userId, method);
  await audit({
    actorId: userId,
    action: 'auth.login_password',
    targetType: 'user',
    targetId: userId,
    ip,
  });
  const me = await getCurrentUserAfterLogin(userId);
  redirect(await landingPath(me, next));
}

/** getCurrentUser() reads the request cookie, which doesn't include the one just set. */
async function getCurrentUserAfterLogin(userId: string) {
  const current = await getCurrentUser();
  if (current?.id === userId) return current;
  const [u] = await sql<
    {
      id: string;
      name: string | null;
      phone: string;
      email: string | null;
      platformRole: 'USER' | 'EXECUTIVE' | 'SUPER_ADMIN';
      hasPassword: boolean;
    }[]
  >`
    select id, name, phone, email, platform_role as "platformRole", (password_hash is not null) as "hasPassword"
    from users where id = ${userId}`;
  return {
    ...u,
    sessionId: '',
    sessionMethod: 'otp' as const,
    totpEnabled: false,
    mfaVerified: false,
    viewAsSalonId: null,
    viewAsUntil: null,
  };
}
