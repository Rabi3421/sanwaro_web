import 'server-only';
import { requireMembership } from '@/server/auth/roles';
import type { Viewer } from '@/server/staff-portal';

/** Every staff page: a team member (not the owner) of the salon they're working in. */
export async function requireStaff(path: string) {
  const { user, membership, memberships } = await requireMembership(['RECEPTION', 'STAFF'], path);
  const viewer: Viewer = {
    salonId: membership.salonId,
    userId: user.id,
    role: membership.role as Viewer['role'],
  };
  return { user, membership, memberships, viewer, frontDesk: membership.role === 'RECEPTION' };
}
