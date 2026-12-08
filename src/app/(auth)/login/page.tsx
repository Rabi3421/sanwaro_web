import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/auth/session';
import { landingPath } from '@/server/auth/roles';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; method?: string }>;
}) {
  const { next, method } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(await landingPath(user, next, { rememberSalon: false }));

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Sign in</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Customers, salon owners and staff all sign in here. We’ll take you to the right place.
      </p>
      <LoginForm next={next} initialMethod={method === 'password' ? 'password' : 'phone'} />
    </>
  );
}
