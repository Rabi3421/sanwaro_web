'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';

export default function PromoBannerSection() {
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
    <section ref={sectionRef} className="py-12 md:py-16 px-5 md:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="terracotta-gradient rounded-3xl overflow-hidden relative">
          {/* Noise overlay */}
          <div className="absolute inset-0 noise-overlay" />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 min-h-[340px] relative z-10">
            {/* Text side */}
            <div className="flex flex-col justify-center px-8 md:px-12 py-12 md:py-16">
              <span
                className="text-xs font-700 uppercase tracking-widest text-white/60 mb-4 block reveal-on-scroll"
                style={{ fontWeight: 700 }}
              >
                Limited time offer
              </span>
              <h2 className="font-display text-3xl md:text-4xl lg:text-5xl text-white leading-tight tracking-tight mb-4 reveal-on-scroll">
                Your first Sanwaro booking deserves something special.
              </h2>
              <p className="text-white/80 text-lg mb-8 reveal-on-scroll">
                Get{' '}
                <span className="font-700 text-white" style={{ fontWeight: 700 }}>
                  20% off
                </span>{' '}
                your first appointment. No code needed — discount applied at checkout.
              </p>
              <div className="reveal-on-scroll">
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-2 bg-white text-primary font-700 px-7 py-3.5 rounded-full hover:bg-primary-soft transition-colors text-sm"
                  style={{ fontWeight: 700 }}
                >
                  Explore salons
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </div>

            {/* Image side */}
            <div className="relative min-h-[240px] lg:min-h-0 overflow-hidden">
              <AppImage
                src="https://images.unsplash.com/photo-1616604602676-9b36b3c46c18"
                alt="Stylist applying highlights to client's hair in a bright, warmly lit modern salon"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-top"
              />

              <div className="absolute inset-0 bg-gradient-to-r from-primary/60 via-transparent to-transparent lg:from-transparent lg:via-transparent" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
