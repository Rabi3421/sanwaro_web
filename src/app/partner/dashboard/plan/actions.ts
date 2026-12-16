'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { confirmCheckout, startCheckout } from '@/server/plan-payments';

/** Only the owner pays; the salon always comes from the signed-in owner. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/plan');
  return { salonId: membership.salonId, userId: user.id };
}

export async function startCheckoutAction(plan: unknown, cycle: unknown, upgrade?: boolean) {
  const o = await owner();
  return startCheckout(o.salonId, o.userId, plan, cycle, upgrade === true ? 'UPGRADE' : 'TERM');
}

export async function confirmCheckoutAction(input: {
  orderId?: unknown;
  paymentId?: unknown;
  signature?: unknown;
}) {
  const o = await owner();
  const res = await confirmCheckout(o.salonId, input ?? {});
  revalidatePath('/partner/dashboard', 'layout');
  return res;
}
