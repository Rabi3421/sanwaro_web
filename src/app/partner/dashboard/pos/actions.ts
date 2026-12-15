'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { addPayment, createSale, searchCustomers, type CustomerHit } from '@/server/pos';

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/pos');
  return { userId: user.id, salonId: membership.salonId };
}

function refresh() {
  revalidatePath('/partner/dashboard/pos');
  revalidatePath('/partner/dashboard/billing');
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/partner/dashboard');
}

export async function createSaleAction(input: unknown) {
  const o = await owner();
  const res = await createSale(o.salonId, o.userId, input);
  refresh();
  return res;
}

export async function addPaymentAction(input: unknown) {
  const o = await owner();
  const res = await addPayment(o.salonId, o.userId, input);
  refresh();
  return res;
}

export async function searchCustomersAction(q: string): Promise<CustomerHit[]> {
  const o = await owner();
  return searchCustomers(o.salonId, String(q ?? ''));
}
