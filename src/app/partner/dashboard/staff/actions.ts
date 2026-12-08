'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { addStaff, removeStaff, resetPin, updateStaff } from '@/server/staff';

// The salon always comes from the signed-in owner's membership, never from the browser.
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/staff');
  return { salonId: membership.salonId, actorId: user.id };
}

export async function addStaffAction(input: unknown) {
  const { salonId, actorId } = await owner();
  const res = await addStaff(salonId, actorId, input);
  revalidatePath('/partner/dashboard/staff');
  return res;
}

export async function updateStaffAction(userId: string, input: unknown) {
  const { salonId, actorId } = await owner();
  const res = await updateStaff(salonId, actorId, userId, input);
  revalidatePath('/partner/dashboard/staff');
  return res;
}

export async function resetPinAction(userId: string) {
  const { salonId, actorId } = await owner();
  const res = await resetPin(salonId, actorId, userId);
  revalidatePath('/partner/dashboard/staff');
  return res;
}

export async function removeStaffAction(userId: string) {
  const { salonId, actorId } = await owner();
  const res = await removeStaff(salonId, actorId, userId);
  revalidatePath('/partner/dashboard/staff');
  return res;
}
