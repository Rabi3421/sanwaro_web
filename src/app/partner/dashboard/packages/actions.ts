'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { proOnly } from '@/server/entitlements';
import { deletePlan, savePlan, setPlanActive } from '@/server/packages';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/packages');
  return { salonId: membership.salonId, actorId: user.id };
}

function refresh() {
  revalidatePath('/partner/dashboard/packages');
  revalidatePath('/partner/dashboard/memberships');
  revalidatePath('/partner/dashboard/pos');
}

export async function savePlanAction(id: string | null, input: unknown) {
  const o = await owner();
  const locked = await proOnly(o.salonId, 'packages');
  if (locked) return locked;
  if (id !== null && !isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await savePlan(o.salonId, o.actorId, id, input);
  refresh();
  return res;
}

export async function setPlanActiveAction(id: string, active: boolean) {
  const o = await owner();
  const locked = await proOnly(o.salonId, 'packages');
  if (locked) return locked;
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await setPlanActive(o.salonId, o.actorId, id, active === true);
  refresh();
  return res;
}

export async function deletePlanAction(id: string) {
  const o = await owner();
  const locked = await proOnly(o.salonId, 'packages');
  if (locked) return locked;
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await deletePlan(o.salonId, o.actorId, id);
  refresh();
  return res;
}
