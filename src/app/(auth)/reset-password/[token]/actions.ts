'use server';

import { redirect } from 'next/navigation';
import { createSession } from '@/server/auth/session';
import { resetPassword } from '@/server/auth/reset';

export async function resetPasswordAction(token: string, password: string, confirm: string) {
  const res = await resetPassword(String(token), String(password ?? ''), String(confirm ?? ''));
  if (!res.ok) return res;
  await createSession(res.userId, 'password');
  // The sign-in page sends a signed-in user on to their dashboard (and two-step, if needed).
  redirect('/login');
}
