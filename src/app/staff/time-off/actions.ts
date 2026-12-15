'use server';

import { revalidatePath } from 'next/cache';
import { cancelTimeOff, requestTimeOff } from '@/server/schedule';
import { requireStaff } from '../guard';

export async function requestTimeOffAction(input: unknown) {
  const { viewer } = await requireStaff('/staff/time-off');
  const res = await requestTimeOff(viewer.salonId, viewer.userId, input);
  revalidatePath('/staff/time-off');
  return res;
}

export async function cancelMyTimeOffAction(id: string) {
  const { viewer } = await requireStaff('/staff/time-off');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false as const, error: 'Not found.' };
  const res = await cancelTimeOff(viewer.salonId, viewer.userId, id, false);
  revalidatePath('/staff/time-off');
  return res;
}
