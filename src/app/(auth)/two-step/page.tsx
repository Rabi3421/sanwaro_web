import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isAdminRole, requireUser } from '@/server/auth/session';
import { safeNext } from '@/lib/safe-next';
import TwoStepForm from './TwoStepForm';

export const metadata: Metadata = { title: 'Two-step sign-in' };

export default async function TwoStepPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  const user = await requireUser(`/two-step?next=${encodeURIComponent(next)}`);
  if (!isAdminRole(user.platformRole)) redirect('/choose?denied=1');
  if (!user.totpEnabled) redirect(`/two-step/setup?next=${encodeURIComponent(next)}`);
  if (user.mfaVerified) redirect(next);

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-wider text-primary">Admin sign in</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Enter your app code
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Open your authenticator app and type the 6-digit code shown for Sanwaro.
      </p>
      <TwoStepForm next={next} />
      <form action="/logout" method="post" className="mt-8 border-t border-border pt-6">
        <button className="text-sm font-semibold text-muted-foreground hover:text-foreground">
          Sign out
        </button>
      </form>
    </>
  );
}
