'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import {
  addProduct,
  deleteProduct,
  moveStock,
  setProductActive,
  updateProduct,
} from '@/server/products';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/products');
  return { salonId: membership.salonId, actorId: user.id };
}

function refresh() {
  revalidatePath('/partner/dashboard/products');
  revalidatePath('/partner/dashboard/pos');
}

export async function addProductAction(input: unknown) {
  const o = await owner();
  const res = await addProduct(o.salonId, o.actorId, input);
  refresh();
  return res;
}

export async function updateProductAction(id: string, input: unknown) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await updateProduct(o.salonId, o.actorId, id, input);
  refresh();
  return res;
}

export async function setProductActiveAction(id: string, active: boolean) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await setProductActive(o.salonId, o.actorId, id, active === true);
  refresh();
  return res;
}

export async function deleteProductAction(id: string) {
  const o = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await deleteProduct(o.salonId, o.actorId, id);
  refresh();
  return res;
}

export async function moveStockAction(input: unknown) {
  const o = await owner();
  const res = await moveStock(o.salonId, o.actorId, input);
  refresh();
  return res;
}
