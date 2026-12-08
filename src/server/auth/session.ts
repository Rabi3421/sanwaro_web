import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from '../db';
import { hashToken, randomToken } from '../crypto';
import { clientInfo } from '../request';

export const SESSION_COOKIE = 'sw_session';
const SESSION_DAYS = 30;

export type PlatformRole = 'USER' | 'EXECUTIVE' | 'SUPER_ADMIN';

export interface SessionUser {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  platformRole: PlatformRole;
  hasPassword: boolean;
  sessionId: string;
  sessionMethod: SessionMethod;
  /** Two-step sign-in is set up on this account. */
  totpEnabled: boolean;
  /** This session passed the two-step check. */
  mfaVerified: boolean;
  /** Super admin "view as": the salon being looked at, while it lasts. */
  viewAsSalonId: string | null;
  viewAsUntil: Date | null;
}

export type SessionMethod = 'otp' | 'password' | 'pin';

export async function createSession(userId: string, method: SessionMethod): Promise<void> {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await sql`delete from sessions where token_hash = ${hashToken(previous)}`;

  const token = randomToken();
  const { ip, userAgent } = await clientInfo();
  await sql`
    insert into sessions (user_id, token_hash, expires_at, ip, user_agent, method)
    values (${userId}, ${hashToken(token)}, now() + make_interval(days => ${SESSION_DAYS}::int), ${ip}, ${userAgent}, ${method})`;
  await sql`update users set last_login_at = now() where id = ${userId}`;

  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** The signed-in user for this request, or null. Suspended accounts count as signed out. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await sql<SessionUser[]>`
    select u.id, u.name, u.phone, u.email,
           u.platform_role as "platformRole",
           (u.password_hash is not null) as "hasPassword",
           s.id as "sessionId", s.method as "sessionMethod",
           (u.totp_enabled_at is not null) as "totpEnabled",
           (s.mfa_at is not null) as "mfaVerified",
           case when s.view_as_until > now() then s.view_as_salon_id end as "viewAsSalonId",
           case when s.view_as_until > now() then s.view_as_until end as "viewAsUntil"
    from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${hashToken(token)} and s.expires_at > now() and u.status = 'ACTIVE'`;
  return row ?? null;
});

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${hashToken(token)}`;
  jar.delete(SESSION_COOKIE);
}

/** Ends every session of a user, e.g. after a password change or suspension. */
export async function destroyAllSessions(userId: string, exceptSessionId?: string): Promise<void> {
  await sql`delete from sessions where user_id = ${userId} and id is distinct from ${exceptSessionId ?? null}`;
}

export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  return user;
}

/**
 * Guards admin pages and actions. Admins must also pass two-step sign-in: first
 * they set it up, then every new sign-in asks for a code from their authenticator app.
 */
export async function requirePlatformRole(
  roles: PlatformRole[],
  next?: string
): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!roles.includes(user.platformRole)) redirect('/choose?denied=1');
  const back = next ? `?next=${encodeURIComponent(next)}` : '';
  if (!user.totpEnabled) redirect(`/two-step/setup${back}`);
  if (!user.mfaVerified) redirect(`/two-step${back}`);
  return user;
}

export function isAdminRole(role: PlatformRole) {
  return role === 'SUPER_ADMIN' || role === 'EXECUTIVE';
}

/** Marks the current session as having passed the two-step check. */
export async function markSessionVerified(sessionId: string) {
  await sql`update sessions set mfa_at = now() where id = ${sessionId}`;
}
