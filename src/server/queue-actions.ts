'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from './auth/roles';
import { sql } from './db';
import { createBill, voidBill, type BillResult } from './billing';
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
  revalidatePath('/partner/dashboard/billing');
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

/** Owner and reception bill anyone; a stylist (in a shop without reception) only their own customer. */
export async function createBillAction(input: {
  appointmentId: string;
  [field: string]: unknown;
}): Promise<BillResult> {
  const a = await actor();
  const id = typeof input?.appointmentId === 'string' ? input.appointmentId : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'This visit was not found.' };
  if (a.role === 'STAFF') {
    const [mine] = await sql`select 1 from appointments where id = ${id}::uuid
                             and salon_id = ${a.salonId} and staff_id = ${a.userId}`;
    if (!mine) return { ok: false, error: 'You can only bill your own customers.' };
  }
  const res = await createBill(a.salonId, a.userId, input);
  refresh();
  return res;
}

/** Only the owner can void a bill, so collected cash can't quietly disappear. */
export async function voidBillAction(billId: string, reason: string): Promise<QueueResult> {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/queue');
  const res = await voidBill(membership.salonId, user.id, billId, reason);
  refresh();
  return res;
}
