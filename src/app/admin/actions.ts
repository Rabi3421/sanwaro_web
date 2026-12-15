'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePlatformRole } from '@/server/auth/session';
import {
  resetTwoStep,
  setExecutive,
  setSalonSuspended,
  setUserSuspended,
  signOutEverywhere,
  startViewAs,
  stopViewAs,
} from '@/server/admin';
import { mailTest } from '@/server/onboarding-mail';

const superAdmin = () => requirePlatformRole(['SUPER_ADMIN']);

export async function setSalonSuspendedAction(salonId: string, suspend: boolean, reason: string) {
  const res = await setSalonSuspended(await superAdmin(), salonId, suspend, reason);
  revalidatePath('/admin', 'layout');
  return res;
}

export async function setUserSuspendedAction(userId: string, suspend: boolean, reason: string) {
  const res = await setUserSuspended(await superAdmin(), userId, suspend, reason);
  revalidatePath('/admin', 'layout');
  return res;
}

export async function setExecutiveAction(userId: string, on: boolean) {
  const res = await setExecutive(await superAdmin(), userId, on);
  revalidatePath('/admin', 'layout');
  return res;
}

export async function resetTwoStepAction(userId: string) {
  const res = await resetTwoStep(await superAdmin(), userId);
  revalidatePath(`/admin/users/${userId}`);
  return res;
}

export async function signOutEverywhereAction(userId: string) {
  const res = await signOutEverywhere(await superAdmin(), userId);
  revalidatePath(`/admin/users/${userId}`);
  return res;
}

export async function startViewAsAction(salonId: string) {
  const res = await startViewAs(await superAdmin(), salonId);
  if (!res.ok) return res;
  redirect('/partner/dashboard');
}

export async function stopViewAsAction() {
  const salonId = await stopViewAs(await superAdmin());
  redirect(salonId ? `/admin/salons/${salonId}` : '/admin/salons');
}

export async function sendTestEmailAction(to: string) {
  const me = await requirePlatformRole(['SUPER_ADMIN']);
  const email = String(to ?? '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { ok: false as const, error: 'Enter an email address.' };
  const res = await mailTest(email, me.id);
  revalidatePath('/admin/emails');
  return res;
}
