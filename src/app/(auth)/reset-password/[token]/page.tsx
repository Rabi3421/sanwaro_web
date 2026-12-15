import type { Metadata } from 'next';
import Link from 'next/link';
import { resetLinkInfo } from '@/server/auth/reset';
import ResetForm from './ResetForm';

export const metadata: Metadata = { title: 'Set a new password' };

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const info = await resetLinkInfo(token);
  if (!info)
    return (
      <>
        <h1 className="font-display text-3xl font-semibold text-foreground">
          This link has expired
        </h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          Password links work once, for 60 minutes. Ask for a new one.
        </p>
        <Link
          href="/forgot-password"
          className="btn-primary mt-8 inline-flex h-12 items-center rounded-full px-6 text-sm"
        >
          Send a new link
        </Link>
      </>
    );
  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Set a new password</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        For <b className="text-foreground">{info.email}</b>. You’ll be signed out everywhere else.
      </p>
      <ResetForm token={token} />
    </>
  );
}
