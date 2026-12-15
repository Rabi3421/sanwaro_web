import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import StaffNav from './StaffNav';

/** Header (salon, who they are, switch, sign out) and tabs for every staff page. */
export default function StaffShell({
  salonName,
  who,
  canSwitch,
  wide,
  frontDesk = false,
  children,
}: {
  salonName: string;
  who: string;
  canSwitch: boolean;
  wide?: boolean;
  /** Front desk gets Calendar and Billing tabs. */
  frontDesk?: boolean;
  children: React.ReactNode;
}) {
  const width = wide ? 'max-w-6xl' : 'max-w-3xl';
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className={cn('mx-auto flex h-16 items-center justify-between gap-4 px-5', width)}>
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={100} height={28} />
            <span className="hidden min-w-0 truncate border-l border-border pl-3 text-sm sm:block">
              <span className="font-semibold text-foreground">{salonName}</span>
              <span className="text-muted-foreground"> · {who}</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-4 text-sm">
            {canSwitch && (
              <Link href="/choose" className="font-semibold text-primary">
                Switch
              </Link>
            )}
            <form action="/logout" method="post">
              <button className="font-semibold text-muted-foreground hover:text-foreground">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <div className={cn('mx-auto px-3', width)}>
          <StaffNav frontDesk={frontDesk} />
        </div>
      </header>
      <main className={cn('mx-auto px-5 py-6 md:py-8', width)}>
        <p className="mb-3 text-sm font-semibold text-muted-foreground sm:hidden">
          {salonName} · {who}
        </p>
        {children}
      </main>
    </>
  );
}
