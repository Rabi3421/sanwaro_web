import React from 'react';
import Link from 'next/link';
import RevealSection from '@/components/marketing/RevealSection';
import { ctaLinks } from '@/config/navigation';

/** Compact charcoal band inviting salon owners, for customer-facing pages. */
export default function PartnerCtaBand() {
  return (
    <RevealSection className="px-5 py-12 md:px-8 md:py-16">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-foreground">
        <div className="noise-overlay absolute inset-0" />
        <div className="blob-primary pointer-events-none absolute -right-10 -top-10 h-80 w-80 opacity-30" />
        <div className="relative z-10 flex flex-col gap-8 px-8 py-10 md:px-12 md:py-14 lg:flex-row lg:items-center lg:justify-between">
          <div className="reveal-on-scroll max-w-xl">
            <span className="mb-3 block text-xs font-bold uppercase tracking-widest text-primary">
              For salon owners
            </span>
            <h2 className="font-display text-3xl leading-tight tracking-tight text-white md:text-4xl">
              Own a salon? <span className="italic text-primary-soft">Join Sanwaro.</span>
            </h2>
            <p className="mt-3 text-base leading-relaxed text-white/65 md:text-lg">
              Show your services and team, set your hours and start receiving appointments. Free to
              join during our early pilot.
            </p>
          </div>
          <div className="reveal-on-scroll flex flex-col gap-3 sm:flex-row lg:flex-shrink-0">
            <Link
              href={ctaLinks.joinPartner.href}
              className="btn-primary px-7 py-3.5 text-center text-sm"
            >
              {ctaLinks.joinPartner.label}
            </Link>
            <Link href="/for-business" className="btn-ghost-white px-7 py-3.5 text-center text-sm">
              How it works for salons
            </Link>
          </div>
        </div>
      </div>
    </RevealSection>
  );
}
