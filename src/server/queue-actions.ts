'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from './auth/roles';
import {
  addWalkIn,
  callNext,
  closeEntry,
  finishService,
  reopenEntry,
  setServesCustomers,
  startService,
  type QueueResult,
} from './queue';

/** The salon always comes from the signed-in member, never from the browser. */
async function actor() {
  const { user, membership } = await requireMembership(['OWNER', 'RECEPTION', 'STAFF'], '/staff');
  return { userId: user.id, salonId: membership.salonId, role: membership.role };
}

function refresh() {
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/staff');
}

const notAllowed = { ok: false as const, error: 'Only the owner or reception can do that.' };

export async function addWalkInAction(input: unknown) {
  const a = await actor();
  const res = await addWalkIn(a.salonId, a.userId, input);
  refresh();
  return res;
}

export async function startServiceAction(entryId: string, stylistId: string): Promise<QueueResult> {
  const a = await actor();
  if (a.role === 'STAFF' && stylistId !== a.userId)
    return { ok: false, error: 'You can only start your own customers.' };
  const res = await startService(a.salonId, a.userId, entryId, stylistId);
  refresh();
  return res;
}

export async function callNextAction(stylistId: string) {
  const a = await actor();
  if (a.role === 'STAFF' && stylistId !== a.userId)
    return { ok: false as const, error: 'You can only call your own next customer.' };
  const res = await callNext(a.salonId, a.userId, stylistId);
  refresh();
  return res;
}

export async function finishServiceAction(entryId: string): Promise<QueueResult> {
  const a = await actor();
  const res = await finishService(
    a.salonId,
    a.userId,
    entryId,
    a.role === 'STAFF' ? a.userId : undefined
  );
  refresh();
  return res;
}

export async function closeEntryAction(
  entryId: string,
  outcome: 'CANCELLED' | 'NO_SHOW'
): Promise<QueueResult> {
  const a = await actor();
  const res = await closeEntry(a.salonId, a.userId, entryId, outcome);
  refresh();
  return res;
}

export async function reopenEntryAction(entryId: string): Promise<QueueResult> {
  const a = await actor();
  if (a.role === 'STAFF') return notAllowed;
  const res = await reopenEntry(a.salonId, a.userId, entryId);
  refresh();
  return res;
}

/** Owner switch: "I also cut hair", which puts them on the queue board. */
export async function setOwnerServesAction(on: boolean): Promise<QueueResult> {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/queue');
  await setServesCustomers(membership.salonId, user.id, on);
  refresh();
  return { ok: true };
}
