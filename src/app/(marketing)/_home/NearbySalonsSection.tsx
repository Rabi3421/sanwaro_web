'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import SalonCard, { SalonCardProps } from './SalonCard';

/** Kinds of places customers can discover in the app (illustrative, not real listings). */
const studioTypes: SalonCardProps[] = [
  {
    id: 'unisex-salons',
    name: 'Unisex salons',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png',
    imageAlt:
      'Bright modern salon interior with white styling chairs, large mirrors, well-lit warm atmosphere',
    description: 'Cuts, colour, styling and skin care for everyone.',
    tags: ['Haircut', 'Colour', 'Spa'],
    href: '/download',
  },
  {
    id: 'barbershops',
    name: 'Barbershops',
    image: 'https://images.unsplash.com/photo-1442595449221-4697415c7fe0',
    imageAlt:
      'Vintage-style barber shop with leather chairs, wooden shelves, clean masculine interior',
    description: 'Sharp fades, beard work and classic shaves.',
    tags: ["Men's Grooming", 'Beard', 'Haircut'],
    href: '/download',
  },
  {
    id: 'beauty-parlours',
    name: 'Beauty parlours',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_49723b51a-1788967694347.png',
    imageAlt:
      'Elegant beauty parlour with soft lighting, pink and white decor, professional styling stations',
    description: 'Facials, waxing, threading and nail care.',
    tags: ['Facial', 'Nails', 'Waxing'],
    href: '/download',
  },
  {
    id: 'spa-wellness',
    name: 'Spa & wellness',
    image: 'https://images.unsplash.com/photo-1651065213855-e6094f99ee65',
    imageAlt:
      'Tranquil spa interior with candles, bamboo accents, calming earthy tones and massage tables',
    description: 'Massages and rituals to slow down and unwind.',
    tags: ['Spa', 'Massage', 'Facial'],
    href: '/download',
  },
];

export default function NearbySalonsSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.querySelectorAll('.reveal-on-scroll').forEach((el, i) => {
              setTimeout(() => el.classList.add('is-visible'), i * 100);
            });
          }
        });
      },
      { threshold: 0.1 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="section-padding bg-background">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="flex items-end justify-between mb-10 reveal-on-scroll">
          <div>
            <span
              className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
              style={{ fontWeight: 700 }}
            >
              In the app
            </span>
            <h2 className="font-display text-section-title text-foreground tracking-tight">
              Every kind of studio, one app
            </h2>
          </div>
          <Link
            href="/download"
            className="hidden sm:flex items-center gap-1.5 text-sm font-600 text-primary hover:text-primary-dark transition-colors"
            style={{ fontWeight: 600 }}
          >
            Get the app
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6">
          {studioTypes.map((studio, i) => (
            <div
              key={studio.id}
              className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)} h-full`}
            >
              <SalonCard {...studio} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
