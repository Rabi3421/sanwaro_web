'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { importCustomers, setCustomerBlocked, updateCustomer } from '@/server/customers';

/** Anyone on the team can keep a customer's notes up to date. */
export async function updateCustomerAction(customerId: string, input: unknown) {
  const { user, membership } = await requireMembership(
    ['OWNER', 'RECEPTION', 'STAFF'],
    '/partner/dashboard/customers'
  );
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) return { ok: false as const, error: 'Not found.' };
  const res = await updateCustomer(membership.salonId, user.id, customerId, input);
  revalidatePath('/partner/dashboard/customers');
  revalidatePath('/staff');
  return res;
}

async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/customers');
  return { salonId: membership.salonId, actorId: user.id };
}

export async function setCustomerBlockedAction(
  customerId: string,
  blocked: boolean,
  reason: string
) {
  const o = await owner();
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) return { ok: false as const, error: 'Not found.' };
  const res = await setCustomerBlocked(
    o.salonId,
    o.actorId,
    customerId,
    blocked === true,
    String(reason ?? '')
  );
  revalidatePath('/partner/dashboard/customers');
  return res;
}

export async function importCustomersAction(text: string) {
  const o = await owner();
  if (typeof text !== 'string') return { ok: false as const, error: 'Pick a CSV file.' };
  const res = await importCustomers(o.salonId, o.actorId, text);
  revalidatePath('/partner/dashboard/customers');
  return res;
}
