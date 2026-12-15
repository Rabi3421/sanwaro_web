import type { Metadata } from 'next';
import ForgotForm from './ForgotForm';

export const metadata: Metadata = { title: 'Forgot password' };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; expired?: string }>;
}) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">
        {sp.expired ? 'Get a new link' : 'Forgot your password?'}
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        {sp.expired
          ? 'Your activation link has expired. Enter your email and we’ll send a new one so you can set your password.'
          : 'Enter your email and we’ll send you a link to set a new one.'}
      </p>
      <ForgotForm initialEmail={(sp.email ?? '').slice(0, 200)} />
    </>
  );
}
