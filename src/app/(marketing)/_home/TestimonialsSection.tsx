'use client';

import React, { useEffect, useRef } from 'react';
import AppImage from '@/components/ui/AppImage';

const testimonials = [
  {
    id: 't1',
    quote:
      "I found a salon 5 minutes from my office in Andheri, booked a haircut for the same evening, and it was done in 2 taps. No calling, no guessing if they're available. This is how it should always work.",
    name: 'Arjun Mehta',
    role: 'Product Designer',
    city: 'Mumbai',
    avatar: 'https://img.rocket.new/generatedImages/rocket_gen_img_10191a2da-1763301362283.png',
    avatarAlt: 'Arjun Mehta, young Indian professional man smiling, casual attire',
    rating: 5,
  },
  {
    id: 't2',
    quote:
      'As someone who gets bridal prep done, finding a salon that does the full package is always stressful. Sanwaro showed me salons that list bridal services with actual prices. Booked in minutes.',
    name: 'Sneha Iyer',
    role: 'Software Engineer',
    city: 'Bengaluru',
    avatar: 'https://img.rocket.new/generatedImages/rocket_gen_img_14b3a32aa-1772054739413.png',
    avatarAlt: 'Sneha Iyer, young Indian woman smiling warmly, professional setting',
    rating: 5,
  },
  {
    id: 't3',
    quote:
      'I manage a busy schedule and I hate calling salons to check availability. Sanwaro shows real-time slots. I booked a beard trim and haircut at The Grooming Club in Indiranagar in under 3 minutes.',
    name: 'Rahul Nair',
    role: 'Startup Founder',
    city: 'Hyderabad',
    avatar: 'https://img.rocket.new/generatedImages/rocket_gen_img_15a0ea664-1763296536479.png',
    avatarAlt: 'Rahul Nair, Indian man in his 30s with warm smile, business casual',
    rating: 5,
  },
];

export default function TestimonialsSection() {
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
        <div className="text-center mb-12 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Real stories
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight">
            What people are saying
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
          {testimonials?.map((t, i) => (
            <div
              key={t?.id}
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} bg-card rounded-2xl border border-border p-6 shadow-card flex flex-col gap-5 hover:shadow-card-hover transition-shadow duration-300`}
            >
              {/* Stars */}
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5]?.map((s) => (
                  <svg key={s} width="14" height="14" viewBox="0 0 24 24" className="star-filled">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                ))}
              </div>

              {/* Quote */}
              <p className="text-sm text-foreground/80 leading-relaxed flex-1 italic">
                &ldquo;{t?.quote}&rdquo;
              </p>

              {/* Author */}
              <div className="flex items-center gap-3 pt-3 border-t border-border">
                <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-primary-soft">
                  <AppImage
                    src={t?.avatar}
                    alt={t?.avatarAlt}
                    width={40}
                    height={40}
                    className="object-cover w-full h-full"
                  />
                </div>
                <div>
                  <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                    {t?.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t?.role} · {t?.city}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
