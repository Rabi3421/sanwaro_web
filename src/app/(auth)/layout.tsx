import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const points = [
  'Customers book any salon near them',
  'Salon owners run bookings, queue and billing',
  'Staff see their own day and earnings',
];

/** Split layout for login, role chooser and account activation. */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="relative hidden w-[44%] max-w-[560px] flex-col justify-between overflow-hidden bg-primary-deep p-12 text-white lg:flex">
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary opacity-40 blur-3xl"
        />
        <Link href="/" className="relative inline-flex">
          <Image
            src="/assets/brand/logo-cream.png"
            alt="Sanwaro"
            width={150}
            height={42}
            priority
          />
        </Link>
        <div className="relative">
          <h1 className="font-display text-4xl font-semibold leading-tight">
            One sign in for
            <br />
            everyone at Sanwaro.
          </h1>
          <ul className="mt-8 space-y-3 text-[15px] text-white/85">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gold"
                />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">Made for local salons in Odisha.</p>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:hidden">
          <Link href="/">
            <Image
              src="/assets/brand/logo-terracotta.png"
              alt="Sanwaro"
              width={120}
              height={34}
              priority
            />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 lg:py-12">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
