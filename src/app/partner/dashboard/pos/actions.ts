'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { addPayment, createSale, searchCustomers, type CustomerHit } from '@/server/pos';
import { customerWallet, type Holding } from '@/server/packages';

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
  revalidatePath('/partner/dashboard/packages');
  revalidatePath('/partner/dashboard/memberships');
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

/** The client's live packages and memberships, to pay with at the POS. */
export async function walletAction(customerId: string): Promise<Holding[]> {
  const o = await owner();
  if (typeof customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(customerId)) return [];
  return customerWallet(o.salonId, customerId);
}
