'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { updateCustomer } from '@/server/customers';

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
