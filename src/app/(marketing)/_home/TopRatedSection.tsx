'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

const topRated = [
  {
    id: 'tr1',
    name: 'Noir Hair Studio',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1a10ac698-1772791433982.png',
    imageAlt:
      'Stylish dark-themed hair studio with moody lighting, professional equipment and sleek interior',
    rating: 4.9,
    reviews: 521,
    specialty: 'Hair Colour · Balayage',
    location: 'Jubilee Hills, Hyderabad',
    priceRange: '₹800 – ₹4,500',
    badge: '🏆 Top Rated',
  },
  {
    id: 'tr2',
    name: 'Threads & Tresses',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f4b93a63-1774475924125.png',
    imageAlt:
      'Bright airy salon with natural light, white walls and wooden furniture, minimalist aesthetic',
    rating: 4.8,
    reviews: 384,
    specialty: 'Bridal · Makeup',
    location: 'Viman Nagar, Pune',
    priceRange: '₹1,200 – ₹12,000',
    badge: '💍 Bridal Pick',
  },
  {
    id: 'tr3',
    name: 'The Grooming Club',
    image: 'https://images.unsplash.com/photo-1606845796255-e92cf63a09e0',
    imageAlt:
      "Modern men's grooming lounge with leather barber chairs, dark wood paneling and industrial lighting",
    rating: 4.9,
    reviews: 612,
    specialty: "Men's Grooming · Beard",
    location: 'Indiranagar, Bengaluru',
    priceRange: '₹399 – ₹1,800',
    badge: '✂️ Best Barber',
  },
];

export default function TopRatedSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.querySelectorAll('.reveal-on-scroll').forEach((el, i) => {
              setTimeout(() => el.classList.add('is-visible'), i * 130);
            });
          }
        });
      },
      { threshold: 0.1 }
    );
    if (sectionRef?.current) observer?.observe(sectionRef?.current);
    return () => observer?.disconnect();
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
              Community favourites
            </span>
            <h2 className="font-display text-section-title text-foreground tracking-tight">
              Loved by customers
            </h2>
          </div>
          <Link
            href="/explore"
            className="hidden sm:flex items-center gap-1.5 text-sm font-600 text-primary hover:text-primary-dark transition-colors"
            style={{ fontWeight: 600 }}
          >
            See all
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {topRated?.map((salon, i) => (
            <Link
              key={salon?.id}
              href="/explore"
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} group bg-card rounded-2xl border border-border overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col`}
            >
              {/* Image */}
              <div className="relative h-56 overflow-hidden">
                <AppImage
                  src={salon?.image}
                  alt={salon?.imageAlt}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover grayscale-hover"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                <div
                  className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm text-xs font-700 text-foreground px-3 py-1 rounded-full"
                  style={{ fontWeight: 700 }}
                >
                  {salon?.badge}
                </div>
              </div>

              {/* Content */}
              <div className="p-5 flex flex-col gap-3 flex-1">
                <div>
                  <h3
                    className="text-base font-700 text-foreground mb-1"
                    style={{ fontWeight: 700 }}
                  >
                    {salon?.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">{salon?.specialty}</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5]?.map((s) => (
                      <svg
                        key={s}
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        className="star-filled"
                      >
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                      </svg>
                    ))}
                  </div>
                  <span className="text-xs font-700 text-foreground" style={{ fontWeight: 700 }}>
                    {salon?.rating}
                  </span>
                  <span className="text-xs text-muted-foreground">({salon?.reviews})</span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon
                    name="MapPinIcon"
                    size={12}
                    className="text-muted-foreground flex-shrink-0"
                  />
                  {salon?.location}
                </div>

                <div className="mt-auto pt-3 border-t border-border flex items-center justify-between">
                  <span className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                    {salon?.priceRange}
                  </span>
                  <span
                    className="text-xs font-700 text-primary flex items-center gap-1 group-hover:gap-2 transition-all"
                    style={{ fontWeight: 700 }}
                  >
                    Book
                    <Icon name="ArrowRightIcon" size={13} className="text-primary" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
