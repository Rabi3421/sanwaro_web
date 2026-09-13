'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import SalonCard, { SalonCardProps } from './SalonCard';

const nearbySalons: SalonCardProps[] = [
  {
    id: '1',
    name: 'Glamour Studio',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png',
    imageAlt:
      'Bright modern salon interior with white styling chairs, large mirrors, well-lit warm atmosphere',
    rating: 4.8,
    reviewCount: 312,
    location: 'Bandra West, Mumbai',
    distance: '1.2 km',
    startingPrice: 299,
    isOpen: true,
    tags: ['Haircut', 'Colour', 'Spa'],
  },
  {
    id: '2',
    name: 'The Barber Room',
    image: 'https://images.unsplash.com/photo-1442595449221-4697415c7fe0',
    imageAlt:
      'Vintage-style barber shop with leather chairs, wooden shelves, clean masculine interior',
    rating: 4.9,
    reviewCount: 198,
    location: 'Koramangala, Bengaluru',
    distance: '0.8 km',
    startingPrice: 349,
    isOpen: true,
    tags: ["Men's Grooming", 'Beard', 'Haircut'],
  },
  {
    id: '3',
    name: 'Lotus Beauty Parlour',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_49723b51a-1788967694347.png',
    imageAlt:
      'Elegant beauty parlour with soft lighting, pink and white decor, professional styling stations',
    rating: 4.7,
    reviewCount: 445,
    location: 'Lajpat Nagar, Delhi',
    distance: '2.1 km',
    startingPrice: 499,
    isOpen: false,
    tags: ['Facial', 'Nails', 'Waxing'],
  },
  {
    id: '4',
    name: 'Aura Wellness Spa',
    image: 'https://images.unsplash.com/photo-1651065213855-e6094f99ee65',
    imageAlt:
      'Tranquil spa interior with candles, bamboo accents, calming earthy tones and massage tables',
    rating: 4.9,
    reviewCount: 267,
    location: 'Kalyani Nagar, Pune',
    distance: '1.7 km',
    startingPrice: 799,
    isOpen: true,
    tags: ['Spa', 'Massage', 'Facial'],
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
              Near you
            </span>
            <h2 className="font-display text-section-title text-foreground tracking-tight">
              Salons near you
            </h2>
          </div>
          <Link
            href="/explore"
            className="hidden sm:flex items-center gap-1.5 text-sm font-600 text-primary hover:text-primary-dark transition-colors"
            style={{ fontWeight: 600 }}
          >
            View all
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
          {nearbySalons.map((salon, i) => (
            <div
              key={salon.id}
              className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)}`}
            >
              <SalonCard {...salon} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
