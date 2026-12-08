'use server';

import { redirect } from 'next/navigation';
import { getDestinations, setActiveSalon } from '@/server/auth/roles';
import { requireUser } from '@/server/auth/session';

export async function chooseDestination(formData: FormData) {
  const user = await requireUser();
  const key = String(formData.get('key') ?? '');
  const dest = (await getDestinations(user)).find((d) => d.key === key);
  if (!dest) redirect('/choose');
  if (dest.salonId) await setActiveSalon(dest.salonId);
  redirect(dest.href);
}
