'use server';

import { sql } from './db';
import { hashPassword, verifyPassword } from './crypto';
import { normalizeIndianPhone } from './phone';
import { requestOtp, verifyOtp } from './auth/otp';
import { destroyAllSessions, requireUser } from './auth/session';
import { passwordProblem } from './auth/password-rules';
import { audit } from './audit';
import { clientInfo } from './request';

type Result = { ok: true; message?: string; devCode?: string } | { ok: false; error: string };

export async function changePassword(
  current: string,
  next: string,
  confirm: string
): Promise<Result> {
  const user = await requireUser();
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  if (next !== confirm) return { ok: false, error: 'The two new passwords don’t match.' };

  const [row] = await sql<
    { password_hash: string | null }[]
  >`select password_hash from users where id = ${user.id}`;
  // Signing in by OTP proves phone ownership, so a forgotten password can be replaced.
  const needsCurrent = row.password_hash && user.sessionMethod !== 'otp';
  if (needsCurrent && !(await verifyPassword(current, row.password_hash))) {
    return { ok: false, error: 'Your current password is wrong.' };
  }

  await sql`update users set password_hash = ${await hashPassword(next)}, updated_at = now() where id = ${user.id}`;
  await destroyAllSessions(user.id, user.sessionId);
  const { ip } = await clientInfo();
  await audit({
    actorId: user.id,
    action: 'account.password_changed',
    targetType: 'user',
    targetId: user.id,
    ip,
  });
  return { ok: true, message: 'Password updated. Other devices were signed out.' };
}

export async function sendPhoneChangeCode(rawPhone: string): Promise<Result> {
  const user = await requireUser();
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  if (phone === user.phone) return { ok: false, error: 'That is already your number.' };
  const [taken] = await sql`select 1 from users where phone = ${phone}`;
  if (taken)
    return { ok: false, error: 'This number is already linked to another Sanwaro account.' };
  const { ip } = await clientInfo();
  const res = await requestOtp(phone, 'CHANGE_PHONE', ip);
  return res.ok ? { ok: true, devCode: res.devCode } : { ok: false, error: res.error };
}

export async function confirmPhoneChange(rawPhone: string, code: string): Promise<Result> {
  const user = await requireUser();
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  const check = await verifyOtp(phone, 'CHANGE_PHONE', code.trim());
  if (!check.ok) return check;
  try {
    await sql`update users set phone = ${phone}, phone_verified_at = now(), updated_at = now() where id = ${user.id}`;
  } catch {
    return { ok: false, error: 'This number is already linked to another Sanwaro account.' };
  }
  await destroyAllSessions(user.id, user.sessionId);
  const { ip } = await clientInfo();
  await audit({
    actorId: user.id,
    action: 'account.phone_changed',
    targetType: 'user',
    targetId: user.id,
    meta: { from: user.phone.slice(-4), to: phone.slice(-4) },
    ip,
  });
  return { ok: true, message: 'Mobile number updated. Use the new number to sign in.' };
}
