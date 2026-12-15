'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { addPayment, createSale, searchCustomers, type CustomerHit } from '@/server/pos';
import { customerWallet, type Holding } from '@/server/packages';
import { getLoyaltyRules, pointsBalance } from '@/server/loyalty';
import { sql } from '@/server/db';

/**
 * The owner and the front desk bill (the front desk at menu prices, unless the owner allows
 * otherwise: see createSale). The salon always comes from the signed-in member.
 */
async function owner() {
  const { user, membership } = await requireMembership(
    ['OWNER', 'RECEPTION'],
    '/partner/dashboard/pos'
  );
  return { userId: user.id, salonId: membership.salonId };
}

function refresh() {
  revalidatePath('/partner/dashboard/pos');
  revalidatePath('/partner/dashboard/billing');
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/partner/dashboard');
  revalidatePath('/partner/dashboard/packages');
  revalidatePath('/partner/dashboard/memberships');
  revalidatePath('/staff');
  revalidatePath('/staff/billing');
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

/** What the client can pay with: live packages and memberships, and loyalty points. */
export async function walletAction(
  customerId: string
): Promise<{ holdings: Holding[]; points: number | null }> {
  const o = await owner();
  if (typeof customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(customerId))
    return { holdings: [], points: null };
  const rules = await getLoyaltyRules(o.salonId);
  const [holdings, points] = await Promise.all([
    customerWallet(o.salonId, customerId),
    rules.enabled
      ? pointsBalance(sql, o.salonId, customerId, rules).then((b) => b.balance)
      : Promise.resolve(null),
  ]);
  return { holdings, points };
}
