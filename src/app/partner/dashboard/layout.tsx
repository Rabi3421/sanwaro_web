import React, { Suspense } from 'react';
import ViewAsBanner from '@/components/admin/ViewAsBanner';
import Image from 'next/image';
import Link from 'next/link';
import { requireMembership } from '@/server/auth/roles';
import { partnerNavGroups } from '@/config/navigation';
import PartnerNav from './PartnerNav';

/** Pages that exist today; the rest of the owner menu shows as "Soon". */
const READY = [
  '/partner/dashboard',
  '/partner/dashboard/queue',
  '/partner/dashboard/staff',
  '/partner/dashboard/pay',
  '/partner/dashboard/services',
  '/partner/dashboard/profile',
  '/partner/dashboard/customers',
  '/partner/dashboard/bookings',
  '/partner/dashboard/calendar',
  '/partner/dashboard/analytics',
  '/partner/dashboard/settings',
];

export default async function PartnerDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { user, membership, memberships } = await requireMembership(
    ['OWNER'],
    '/partner/dashboard'
  );
  const groups = partnerNavGroups.map((g) => ({
    ...g,
    items: g.items.map((i) => ({ ...i, ready: READY.includes(i.href) })),
  }));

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
      <div className="min-h-screen md:flex">
        <aside className="border-b border-border bg-card md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-shrink-0 md:flex-col md:border-b-0 md:border-r">
          <div className="px-5 py-4 md:py-6">
            <Link href="/partner/dashboard">
              <Image
                src="/assets/brand/logo-terracotta.png"
                alt="Sanwaro"
                width={110}
                height={31}
              />
            </Link>
            <div className="mt-4 rounded-xl bg-muted px-3 py-2.5">
              <p className="truncate text-sm font-bold text-foreground">{membership.salonName}</p>
              <p className="text-xs text-muted-foreground">
                {membership.viewOnly ? 'Viewing as admin' : 'Owner'}
                {memberships.length > 1 && (
                  <>
                    {' · '}
                    <Link href="/choose" className="font-semibold text-primary">
                      Switch
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
          <PartnerNav groups={groups} />
          <div className="hidden border-t border-border p-4 md:mt-auto md:block">
            <p className="truncate text-sm font-semibold text-foreground">
              {user.name ?? user.phone}
            </p>
            <form action="/logout" method="post" className="mt-2">
              <button className="text-sm font-semibold text-muted-foreground hover:text-foreground">
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-5 py-6 md:px-10 md:py-10">{children}</main>
      </div>
    </>
  );
}
