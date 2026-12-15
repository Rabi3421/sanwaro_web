'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { addTimeOff, cancelTimeOff, decideTimeOff, saveHours } from '@/server/schedule';

const BASE = '/partner/dashboard/schedule';
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const notFound = { ok: false as const, error: 'Not found.' };

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], BASE);
  return { salonId: membership.salonId, actorId: user.id };
}

function refresh() {
  revalidatePath(BASE);
  revalidatePath('/partner/dashboard/calendar');
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/staff/time-off');
}

export async function decideAction(id: string, approve: boolean, note: string) {
  const o = await owner();
  if (!isId(id)) return notFound;
  const res = await decideTimeOff(o.salonId, o.actorId, id, approve === true, String(note ?? ''));
  refresh();
  return res;
}

export async function addTimeOffAction(userId: string, input: unknown) {
  const o = await owner();
  if (!isId(userId)) return notFound;
  const res = await addTimeOff(o.salonId, o.actorId, userId, input);
  refresh();
  return res;
}

export async function cancelTimeOffAction(id: string) {
  const o = await owner();
  if (!isId(id)) return notFound;
  const res = await cancelTimeOff(o.salonId, o.actorId, id, true);
  refresh();
  return res;
}

export async function saveHoursAction(userId: string, input: unknown) {
  const o = await owner();
  if (!isId(userId)) return notFound;
  const res = await saveHours(o.salonId, o.actorId, userId, input);
  refresh();
  return res;
}
