'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { updateSalonProfile } from '@/server/salon-profile';

export async function updateProfileAction(input: unknown) {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/profile');
  const res = await updateSalonProfile(membership.salonId, user.id, input);
  // The salon name shows in the sidebar, the queue and the staff screens.
  revalidatePath('/', 'layout');
  return res;
}
