import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isAdminRole, requireUser } from '@/server/auth/session';
import { setupDetails } from '@/server/auth/two-step';
import { safeNext } from '@/lib/safe-next';
import SetupForm from './SetupForm';

export const metadata: Metadata = { title: 'Set up two-step sign-in' };

export default async function TwoStepSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  const user = await requireUser(`/two-step/setup?next=${encodeURIComponent(next)}`);
  if (!isAdminRole(user.platformRole)) redirect('/choose?denied=1');
  if (user.totpEnabled)
    redirect(user.mfaVerified ? next : `/two-step?next=${encodeURIComponent(next)}`);
  const { key, qr } = await setupDetails(user);

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-wider text-primary">
        Required for admins
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Set up two-step sign-in
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Admin accounts can see every salon, so each sign-in also needs a code from an app on your
        phone. It takes about a minute.
      </p>
      <SetupForm qr={qr} secretKey={key} next={next} />
    </>
  );
}
