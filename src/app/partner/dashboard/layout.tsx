import React, { Suspense } from 'react';
import ViewAsBanner from '@/components/admin/ViewAsBanner';
import { requireMembership } from '@/server/auth/roles';
import { PARTNER_READY_PAGES, partnerNav, partnerNavFooter } from '@/config/navigation';
import DashboardShell from './DashboardShell';
import { getSalonPlan } from '@/server/subscription';
import { PRO_PAGES, statusLabel } from '@/lib/plans';
import { getEntitlements } from '@/server/entitlements';

export default async function PartnerDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { user, membership, memberships } = await requireMembership(
    ['OWNER'],
    '/partner/dashboard'
  );

  const sub = await getSalonPlan(membership.salonId);
  const plan = statusLabel(sub);
  const day = (d: string) =>
    new Date(d).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
    });
  // Once the trial or term has ended, say so on every page until the owner pays.
  const alert =
    sub.state === 'GRACE'
      ? {
          tone: 'warn' as const,
          text: `Your ${sub.paidPlan ? 'plan' : 'free trial'} has ended. Everything keeps working until ${day(sub.graceEndsAt)}; after that new bookings, walk-ins and sales pause.`,
        }
      : sub.state === 'EXPIRED'
        ? {
            tone: 'bad' as const,
            text: 'Your plan has ended. New online bookings, walk-ins and sales are paused; existing bookings, bills and reports are safe.',
          }
        : null;
  const locked = (await getEntitlements(membership.salonId)).pro ? [] : Object.keys(PRO_PAGES);
  const until = user.viewAsUntil
    ? new Intl.DateTimeFormat('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }).format(user.viewAsUntil)
    : '';

  return (
    <>
      {membership.viewOnly && (
        <Suspense>
          <ViewAsBanner salonName={membership.salonName} until={until} />
        </Suspense>
      )}
      <DashboardShell
        nav={partnerNav}
        footer={partnerNavFooter}
        ready={PARTNER_READY_PAGES}
        salon={{ salonId: membership.salonId, salonName: membership.salonName }}
        salons={memberships.map((m) => ({ salonId: m.salonId, salonName: m.salonName }))}
        userName={user.name ?? ''}
        userPhone={user.phone}
        viewOnly={!!membership.viewOnly}
        plan={plan}
        locked={locked}
      >
        {alert && (
          <div
            role="alert"
            className={
              alert.tone === 'bad'
                ? 'mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-5 py-3.5 text-sm font-semibold text-danger-foreground'
                : 'mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-soft px-5 py-3.5 text-sm font-semibold text-warning-foreground'
            }
          >
            <span>{alert.text}</span>
            <a
              href="/partner/dashboard/plan"
              className="rounded-full bg-card px-4 py-1.5 text-xs font-bold text-foreground"
            >
              Choose a plan
            </a>
          </div>
        )}
        {children}
      </DashboardShell>
    </>
  );
}
