'use server';

import { revalidatePath } from 'next/cache';
import { requirePlatformRole } from '@/server/auth/session';
import {
  approveApplication,
  rejectApplication,
  requestChanges,
  resendOwnerLogin,
  type ReviewResult,
} from '@/server/review';

export async function decide(
  id: string,
  decision: 'approve' | 'changes' | 'reject',
  note: string
): Promise<ReviewResult> {
  const reviewer = await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE']);
  const res =
    decision === 'approve'
      ? await approveApplication(id, reviewer, note)
      : decision === 'changes'
        ? await requestChanges(id, reviewer, note)
        : await rejectApplication(id, reviewer, note);
  revalidatePath('/admin/applications');
  revalidatePath(`/admin/applications/${id}`);
  return res;
}

export async function resendLoginAction(id: string, email: string): Promise<ReviewResult> {
  const reviewer = await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE']);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Not found.' };
  const res = await resendOwnerLogin(id, reviewer, String(email ?? ''));
  revalidatePath(`/admin/applications/${id}`);
  return res;
}
