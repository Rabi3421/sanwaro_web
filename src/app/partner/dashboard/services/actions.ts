'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import {
  addCategory,
  addService,
  deleteCategory,
  deleteService,
  moveCategory,
  setServiceActive,
  updateCategory,
  updateService,
} from '@/server/menu';

const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

async function owner() {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/services');
  return { salonId: membership.salonId, actorId: user.id };
}

function refresh() {
  revalidatePath('/partner/dashboard/services');
  revalidatePath('/partner/dashboard/queue');
  revalidatePath('/partner/dashboard/pos');
  revalidatePath('/staff');
}

export async function addServiceAction(input: unknown) {
  const { salonId, actorId } = await owner();
  const res = await addService(salonId, actorId, input);
  refresh();
  return res;
}

export async function updateServiceAction(id: string, input: unknown) {
  const { salonId, actorId } = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await updateService(salonId, actorId, id, input);
  refresh();
  return res;
}

export async function setServiceActiveAction(id: string, active: boolean) {
  const { salonId, actorId } = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await setServiceActive(salonId, actorId, id, active === true);
  refresh();
  return res;
}

export async function deleteServiceAction(id: string) {
  const { salonId, actorId } = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await deleteService(salonId, actorId, id);
  refresh();
  return res;
}

export async function addCategoryAction(input: unknown) {
  const { salonId, actorId } = await owner();
  const res = await addCategory(salonId, actorId, input);
  refresh();
  return res;
}

export async function updateCategoryAction(id: string, input: unknown) {
  const { salonId, actorId } = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await updateCategory(salonId, actorId, id, input);
  refresh();
  return res;
}

export async function deleteCategoryAction(id: string) {
  const { salonId, actorId } = await owner();
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await deleteCategory(salonId, actorId, id);
  refresh();
  return res;
}

export async function moveCategoryAction(id: string, dir: 'up' | 'down') {
  const { salonId } = await owner();
  if (!isId(id) || (dir !== 'up' && dir !== 'down'))
    return { ok: false as const, error: 'Not found.' };
  const res = await moveCategory(salonId, id, dir);
  refresh();
  return res;
}
