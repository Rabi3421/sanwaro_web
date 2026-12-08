'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { recordPayout, voidPayout } from '@/server/pay';

// Only the owner hands out money. The salon comes from their membership, never the browser.
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/pay');
  return { salonId: membership.salonId, actorId: user.id };
}

export async function recordPayoutAction(input: unknown) {
  const { salonId, actorId } = await owner();
  const res = await recordPayout(salonId, actorId, input);
  revalidatePath('/partner/dashboard/pay');
  revalidatePath('/staff/pay');
  return res;
}

export async function voidPayoutAction(payoutId: string) {
  const { salonId, actorId } = await owner();
  if (!/^[0-9a-f-]{36}$/i.test(payoutId)) return { ok: false as const, error: 'Not found.' };
  const res = await voidPayout(salonId, actorId, payoutId);
  revalidatePath('/partner/dashboard/pay');
  revalidatePath('/staff/pay');
  return res;
}
