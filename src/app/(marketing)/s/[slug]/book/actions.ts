'use server';

import { getCurrentUser } from '@/server/auth/session';
import { createBooking, type BookingResult } from '@/server/booking';

export async function bookAction(input: unknown): Promise<BookingResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to confirm your booking.' };
  return createBooking(user, input);
}
