'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import {
  cancelBooking,
  checkInBooking,
  markNoShow,
  moveBooking,
  ownerBook,
  ownerSlots,
} from '@/server/appointments';
import { searchCustomers, type CustomerHit } from '@/server/pos';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/**
 * The owner and the front desk book, move, check in and cancel. The salon always comes from
 * the signed-in member, never from the browser.
 */
async function owner() {
  const { user, membership } = await requireMembership(
    ['OWNER', 'RECEPTION'],
    '/partner/dashboard/calendar'
  );
  return { salonId: membership.salonId, actorId: user.id };
}

function refresh() {
  revalidatePath('/partner/dashboard/calendar');
  revalidatePath('/partner/dashboard/bookings');
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/partner/dashboard');
  revalidatePath('/staff');
  revalidatePath('/staff/calendar');
  revalidatePath('/staff/bookings');
}

export async function slotsAction(
  date: string,
  serviceIds: string[],
  staffId: string | null,
  exceptId: string | null = null
) {
  const o = await owner();
  if (!Array.isArray(serviceIds) || !serviceIds.every(isId))
    return { ok: false as const, error: 'Pick services from your menu.' };
  return ownerSlots(
    o.salonId,
    String(date),
    serviceIds,
    isId(staffId) ? staffId : null,
    isId(exceptId) ? exceptId : null
  );
}

export async function bookAction(input: unknown) {
  const o = await owner();
  const res = await ownerBook(o.salonId, o.actorId, input);
  refresh();
  return res;
}

export async function moveBookingAction(id: string, input: unknown) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await moveBooking(o.salonId, o.actorId, id, input);
  refresh();
  return res;
}

export async function checkInAction(id: string) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await checkInBooking(o.salonId, o.actorId, id);
  refresh();
  return res;
}

export async function cancelBookingAction(id: string, notify: boolean) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await cancelBooking(o.salonId, o.actorId, id, notify === true);
  refresh();
  return res;
}

export async function noShowAction(id: string) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await markNoShow(o.salonId, o.actorId, id);
  refresh();
  return res;
}

export async function searchClientsAction(q: string): Promise<CustomerHit[]> {
  const o = await owner();
  return searchCustomers(o.salonId, String(q ?? ''));
}
