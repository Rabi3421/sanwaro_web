'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/server/auth/session';
import { cancelMyBooking } from '@/server/booking';

export async function cancelBookingAction(id: string) {
  const user = await requireUser('/bookings');
  const res = await cancelMyBooking(user, id);
  revalidatePath('/bookings');
  revalidatePath(`/bookings/${id}`);
  return res;
}
