import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from '../db';
import { requireUser, type SessionUser } from './session';

export type MemberRole = 'OWNER' | 'RECEPTION' | 'STAFF';

export interface Membership {
  salonId: string;
  salonName: string;
  salonSlug: string;
  salonStatus: 'DRAFT' | 'ACTIVE' | 'SUSPENDED';
  role: MemberRole;
}

export interface Destination {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  salonId?: string;
}

const ACTIVE_SALON_COOKIE = 'sw_salon';

export async function getMemberships(userId: string): Promise<Membership[]> {
  return sql<Membership[]>`
    select m.salon_id as "salonId", s.name as "salonName", s.slug as "salonSlug",
           s.status as "salonStatus", m.role
    from salon_members m join salons s on s.id = m.salon_id
    where m.user_id = ${userId} and m.active and m.removed_at is null
    order by (m.role = 'OWNER') desc, s.name`;
}

const roleLabel: Record<MemberRole, string> = {
  OWNER: 'Owner',
  RECEPTION: 'Reception',
  STAFF: 'Stylist',
};

/** Every work area this person can open, in priority order. Customers have none. */
export async function getDestinations(user: SessionUser): Promise<Destination[]> {
  const list: Destination[] = [];
  if (user.platformRole === 'SUPER_ADMIN') {
    list.push({
      key: 'admin',
      href: '/admin',
      title: 'Sanwaro Admin',
      subtitle: 'Super admin · full access',
    });
  } else if (user.platformRole === 'EXECUTIVE') {
    list.push({
      key: 'admin',
      href: '/admin/applications',
      title: 'Salon verification',
      subtitle: 'Executive · review applications',
    });
  }
  for (const m of await getMemberships(user.id)) {
    list.push({
      key: `${m.role}:${m.salonId}`,
      href: m.role === 'OWNER' ? '/partner/dashboard' : '/staff',
      title: m.salonName,
      subtitle: roleLabel[m.role],
      salonId: m.salonId,
    });
  }
  return list;
}

/** Where to send someone right after login. */
export async function landingPath(user: SessionUser, next?: string | null): Promise<string> {
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
  const dest = await getDestinations(user);
  if (dest.length === 0) return safeNext ?? '/';
  if (dest.length === 1) {
    if (dest[0].salonId) await setActiveSalon(dest[0].salonId);
    return safeNext ?? dest[0].href;
  }
  return safeNext ?? '/choose';
}

export async function setActiveSalon(salonId: string) {
  (await cookies()).set(ACTIVE_SALON_COOKIE, salonId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

/**
 * Guards salon-scoped pages: the user must be an active member of the chosen
 * salon with one of `roles`. Super admins pass for any salon they pick.
 */
export async function requireMembership(roles: MemberRole[], next: string) {
  const user = await requireUser(next);
  const memberships = (await getMemberships(user.id)).filter((m) => roles.includes(m.role));
  if (memberships.length === 0) redirect('/choose?denied=1');
  const wanted = (await cookies()).get(ACTIVE_SALON_COOKIE)?.value;
  const membership = memberships.find((m) => m.salonId === wanted) ?? memberships[0];
  return { user, membership, memberships };
}
