import 'server-only';
import { cookies, headers } from 'next/headers';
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
  /** Super admin looking at this salon in view-only mode. */
  viewOnly?: boolean;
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
      subtitle:
        m.salonStatus === 'SUSPENDED'
          ? `${roleLabel[m.role]} · Paused by Sanwaro`
          : roleLabel[m.role],
      salonId: m.salonId,
    });
  }
  return list;
}

/** Where to send someone right after login. */
export async function landingPath(
  user: SessionUser,
  next?: string | null,
  /** Pages can't set cookies while rendering; only actions remember the salon. */
  opts: { rememberSalon?: boolean } = {}
): Promise<string> {
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
  const dest = await getDestinations(user);
  if (dest.length === 0) return safeNext ?? '/salons';
  if (dest.length === 1) {
    if (dest[0].salonId && opts.rememberSalon !== false) await setActiveSalon(dest[0].salonId);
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
 * Guards salon-scoped pages and actions: the user must be an active member of the
 * chosen salon with one of `roles`, and the salon must not be suspended.
 *
 * A super admin in "view as" mode gets an owner's view of that salon, read only:
 * any server action (a change) is turned away.
 */
export async function requireMembership(roles: MemberRole[], next: string) {
  const user = await requireUser(next);

  if (user.viewAsSalonId && user.platformRole === 'SUPER_ADMIN' && user.mfaVerified) {
    const [salon] = await sql<{ name: string; slug: string; status: Membership['salonStatus'] }[]>`
      select name, slug, status from salons where id = ${user.viewAsSalonId}`;
    if (salon && roles.includes('OWNER')) {
      await refuseChangesWhileViewing();
      const membership: Membership = {
        salonId: user.viewAsSalonId,
        salonName: salon.name,
        salonSlug: salon.slug,
        salonStatus: salon.status,
        role: 'OWNER',
        viewOnly: true,
      };
      return { user, membership, memberships: [membership] };
    }
  }

  const all = (await getMemberships(user.id)).filter((m) => roles.includes(m.role));
  if (all.length === 0) redirect('/choose?denied=1');
  const wanted = (await cookies()).get(ACTIVE_SALON_COOKIE)?.value;
  const memberships = all.filter((m) => m.salonStatus !== 'SUSPENDED');
  if (
    memberships.length === 0 ||
    all.find((m) => m.salonId === wanted)?.salonStatus === 'SUSPENDED'
  )
    redirect('/salon-paused');
  const membership = memberships.find((m) => m.salonId === wanted) ?? memberships[0];
  return { user, membership, memberships };
}

/** Server actions arrive with a Next-Action header. In view-as mode they are refused. */
async function refuseChangesWhileViewing() {
  const h = await headers();
  if (!h.get('next-action')) return;
  let back = '/partner/dashboard';
  try {
    const ref = new URL(h.get('referer') ?? '');
    if (ref.pathname.startsWith('/partner/dashboard') || ref.pathname === '/staff')
      back = ref.pathname;
  } catch {
    // no usable referer
  }
  redirect(`${back}?view_only=1`);
}
