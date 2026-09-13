'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';

export default function FinalCtaSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.querySelectorAll('.reveal-on-scroll').forEach((el, i) => {
              setTimeout(() => el.classList.add('is-visible'), i * 120);
            });
          }
        });
      },
      { threshold: 0.2 }
    );
    if (sectionRef?.current) observer?.observe(sectionRef?.current);
    return () => observer?.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="py-20 md:py-28 bg-background">
      <div className="max-w-4xl mx-auto px-5 md:px-8 text-center">
        <div className="reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-4 block"
            style={{ fontWeight: 700 }}
          >
            Ready?
          </span>
        </div>
        <h2 className="font-display text-hero-lg text-foreground tracking-tight leading-tight mb-6 reveal-on-scroll text-balance">
          Your next appointment is{' '}
          <span className="italic text-primary">closer than you think.</span>
        </h2>
        <p className="text-muted-foreground text-lg md:text-xl leading-relaxed max-w-xl mx-auto mb-10 reveal-on-scroll">
          Discover salons near you and book in a few taps with the Sanwaro app — launching soon.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 reveal-on-scroll">
          <Link
            href="/download"
            className="btn-primary px-8 py-4 text-base w-full sm:w-auto text-center"
          >
            Get the App
          </Link>
          <Link
            href="/for-business"
            className="btn-outline px-8 py-4 text-base w-full sm:w-auto text-center"
          >
            Join as a Salon Partner
          </Link>
        </div>
      </div>
    </section>
  );
}
