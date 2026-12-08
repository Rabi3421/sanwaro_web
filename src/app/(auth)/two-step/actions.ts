'use server';

import { redirect } from 'next/navigation';
import { requireUser, isAdminRole } from '@/server/auth/session';
import { safeNext } from '@/lib/safe-next';
import { confirmSetup, regenerateRecoveryCodes, verifySecondStep } from '@/server/auth/two-step';

async function adminUser() {
  const user = await requireUser('/two-step');
  if (!isAdminRole(user.platformRole)) redirect('/choose?denied=1');
  return user;
}

export async function confirmSetupAction(code: string) {
  return confirmSetup(await adminUser(), code);
}

export async function verifyAction(code: string, kind: 'app' | 'recovery', next?: string) {
  const res = await verifySecondStep(await adminUser(), code, kind);
  if (!res.ok) return res;
  if (kind === 'recovery') return res; // the page shows how many codes are left before moving on
  redirect(safeNext(next));
}

export async function renewCodesAction(code: string) {
  return regenerateRecoveryCodes(await adminUser(), code);
}
