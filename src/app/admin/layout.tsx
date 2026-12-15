import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { requirePlatformRole } from '@/server/auth/session';
import AdminNav from './AdminNav';
import { pendingApplications } from '@/server/email-admin';

export const metadata: Metadata = {
  title: { default: 'Sanwaro Admin', template: '%s · Sanwaro Admin' },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE'], '/admin');
  const isSuper = user.platformRole === 'SUPER_ADMIN';
  const pending = await pendingApplications();

  return (
    <div className="min-h-screen bg-background text-foreground md:flex">
      <aside className="border-b border-border bg-card md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4 md:py-6">
          <Link
            href={isSuper ? '/admin' : '/admin/applications'}
            className="flex items-center gap-2"
          >
            <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={110} height={31} />
            <span className="rounded-md bg-primary-deep px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Admin
            </span>
          </Link>
        </div>
        <AdminNav isSuper={isSuper} pending={pending} />
        <div className="hidden border-t border-border p-4 md:mt-auto md:block">
          <p className="truncate text-sm font-semibold text-foreground">
            {user.name ?? user.email ?? user.phone}
          </p>
          <p className="text-xs text-muted-foreground">{isSuper ? 'Super admin' : 'Executive'}</p>
          <form action="/logout" method="post" className="mt-3">
            <button className="text-sm font-semibold text-muted-foreground hover:text-foreground">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-6 md:px-10 md:py-10">{children}</main>
    </div>
  );
}
