'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

/** Editorial highlights that lead into the /services page. */
const highlights = [
  {
    id: 'hair-colour',
    name: 'Colour that suits you',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1a10ac698-1772791433982.png',
    imageAlt:
      'Stylish dark-themed hair studio with moody lighting, professional equipment and sleek interior',
    specialty: 'Root touch-ups, global colour and balayage',
    href: '/services#hair-colour',
    badge: '🎨 Hair Colour',
  },
  {
    id: 'bridal',
    name: 'Bridal & occasion makeup',
    image: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f4b93a63-1774475924125.png',
    imageAlt:
      'Bright airy salon with natural light, white walls and wooden furniture, minimalist aesthetic',
    specialty: 'Pre-bridal care, HD makeup and draping',
    href: '/services#bridal',
    badge: '💍 Bridal',
  },
  {
    id: 'beard-grooming',
    name: 'Beard & grooming',
    image: 'https://images.unsplash.com/photo-1606845796255-e92cf63a09e0',
    imageAlt:
      "Modern men's grooming lounge with leather barber chairs, dark wood paneling and industrial lighting",
    specialty: 'Fades, beard styling and hot-towel shaves',
    href: '/services#beard-grooming',
    badge: '✂️ Grooming',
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
              Popular services
            </span>
            <h2 className="font-display text-section-title text-foreground tracking-tight">
              Something for every look
            </h2>
          </div>
          <Link
            href="/services"
            className="hidden sm:flex items-center gap-1.5 text-sm font-600 text-primary hover:text-primary-dark transition-colors"
            style={{ fontWeight: 600 }}
          >
            All services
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
          {highlights.map((item, i) => (
            <Link
              key={item.id}
              href={item.href}
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} group bg-card rounded-2xl border border-border overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col`}
            >
              {/* Image */}
              <div className="relative h-56 overflow-hidden">
                <AppImage
                  src={item.image}
                  alt={item.imageAlt}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover grayscale-hover"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                <div
                  className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm text-xs font-700 text-foreground px-3 py-1 rounded-full"
                  style={{ fontWeight: 700 }}
                >
                  {item.badge}
                </div>
              </div>

              {/* Content */}
              <div className="p-5 flex flex-col gap-3 flex-1">
                <div>
                  <h3
                    className="text-base font-700 text-foreground mb-1"
                    style={{ fontWeight: 700 }}
                  >
                    {item.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">{item.specialty}</p>
                </div>

                <div className="mt-auto pt-3 border-t border-border flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Bookable in the app</span>
                  <span
                    className="text-xs font-700 text-primary flex items-center gap-1 group-hover:gap-2 transition-all"
                    style={{ fontWeight: 700 }}
                  >
                    Explore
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
