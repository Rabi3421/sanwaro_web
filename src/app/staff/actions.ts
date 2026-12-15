'use server';

import { revalidatePath } from 'next/cache';
import { saveStaffClientNote } from '@/server/staff-portal';
import { requireStaff } from './guard';

export async function saveClientNoteAction(customerId: string, notes: string) {
  const { viewer } = await requireStaff('/staff/clients');
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) return { ok: false as const, error: 'Not found.' };
  const res = await saveStaffClientNote(viewer, customerId, String(notes ?? ''));
  revalidatePath('/staff/clients');
  return res;
}
