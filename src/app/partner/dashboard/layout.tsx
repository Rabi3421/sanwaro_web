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

  const plan = statusLabel(await getSalonPlan(membership.salonId));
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
        {children}
      </DashboardShell>
    </>
  );
}
