'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { proOnly } from '@/server/entitlements';
import { replyToReview } from '@/server/reviews';

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/** The salon always comes from the signed-in owner, never from the browser. */
export async function replyAction(id: string, text: string) {
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard/reviews');
  const locked = await proOnly(membership.salonId, 'reviews');
  if (locked) return locked;
  if (!isId(id)) return { ok: false as const, error: 'Not found.' };
  const res = await replyToReview(membership.salonId, user.id, id, String(text ?? ''));
  revalidatePath('/partner/dashboard/reviews');
  return res;
}
