'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import {
  addStaff,
  chooseBasicTeam,
  inviteStaff,
  removeStaff,
  resetPin,
  setTeamCanDiscount,
  updateStaff,
} from '@/server/staff';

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

/** Email the login again, optionally to a new address (only for an unused account). */
export async function sendInviteAction(userId: string, email: string) {
  const { salonId, actorId } = await owner();
  if (!/^[0-9a-f-]{36}$/i.test(userId))
    return { status: 'BLOCKED' as const, message: 'Not found.' };
  const res = await inviteStaff(salonId, actorId, userId, String(email ?? ''), true);
  revalidatePath('/partner/dashboard/staff');
  return res;
}

export async function setTeamDiscountAction(on: boolean) {
  const { salonId, actorId } = await owner();
  const res = await setTeamCanDiscount(salonId, actorId, on === true);
  revalidatePath('/partner/dashboard/staff');
  revalidatePath('/staff/billing');
  return res;
}

/** On Basic: which service staff keep working (the rest are paused until Pro). */
export async function chooseBasicTeamAction(keep: string[]) {
  const { salonId, actorId } = await owner();
  const res = await chooseBasicTeam(salonId, actorId, keep);
  revalidatePath('/partner/dashboard', 'layout');
  return res;
}
