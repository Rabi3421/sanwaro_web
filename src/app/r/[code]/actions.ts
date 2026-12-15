'use server';

import { revalidatePath } from 'next/cache';
import { submitReview } from '@/server/reviews';

/** Public: the receipt code is the proof that this person was billed. */
export async function rateVisitAction(code: string, rating: number, body: string) {
  const res = await submitReview(String(code ?? ''), {
    rating: Number(rating),
    body: String(body ?? '').slice(0, 2000),
  });
  if (res.ok) revalidatePath(`/r/${code}`);
  return res;
}
