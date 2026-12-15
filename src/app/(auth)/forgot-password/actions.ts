'use server';

import { requestPasswordReset } from '@/server/auth/reset';
import { clientInfo } from '@/server/request';

export async function forgotPasswordAction(email: string) {
  const { ip } = await clientInfo();
  return requestPasswordReset(String(email ?? ''), ip);
}
