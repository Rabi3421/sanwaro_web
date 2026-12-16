'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { proOnly } from '@/server/entitlements';
import { adjustPoints, saveLoyaltyRules } from '@/server/loyalty';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/loyalty');
  return { salonId: membership.salonId, actorId: user.id };
}

export async function saveLoyaltyAction(input: unknown) {
  const o = await owner();
  const locked = await proOnly(o.salonId, 'loyalty');
  if (locked) return locked;
  const res = await saveLoyaltyRules(o.salonId, o.actorId, input);
  revalidatePath('/partner/dashboard/loyalty');
  revalidatePath('/partner/dashboard/pos');
  return res;
}

export async function adjustPointsAction(customerId: string, points: number, note: string) {
  const o = await owner();
  const locked = await proOnly(o.salonId, 'loyalty');
  if (locked) return locked;
  if (!isId(customerId)) return { ok: false as const, error: 'Not found.' };
  const res = await adjustPoints(
    o.salonId,
    o.actorId,
    customerId,
    Number(points),
    String(note ?? '')
  );
  revalidatePath('/partner/dashboard/loyalty');
  revalidatePath('/partner/dashboard/customers');
  return res;
}
