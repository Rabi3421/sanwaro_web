'use server';

import { redirect } from 'next/navigation';
import { getMemberships, setActiveSalon } from '@/server/auth/roles';
import { requireUser } from '@/server/auth/session';

/** Top-bar salon switcher: only salons this person owns, and not paused ones. */
export async function switchSalon(salonId: string) {
  const user = await requireUser('/partner/dashboard');
  const target = (await getMemberships(user.id)).find(
    (m) => m.salonId === salonId && m.role === 'OWNER' && m.salonStatus !== 'SUSPENDED'
  );
  if (target) await setActiveSalon(target.salonId);
  redirect('/partner/dashboard');
}
