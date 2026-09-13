'use client';

import React, { useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';

/*
 * Formerly customer testimonials. Sanwaro is pre-launch, so this keeps the same card
 * layout but explains the value instead. Replace with genuine reviews once they exist.
 */
const values = [
  {
    id: 'no-calls',
    label: 'Convenience',
    text: 'See open times and confirm your appointment in the app — no waiting on hold or back-and-forth messages.',
    title: 'Book without calling',
    subtitle: 'For customers',
    icon: 'PhoneXMarkIcon',
  },
  {
    id: 'upfront',
    label: 'Clarity',
    text: 'Browse each salon’s services and durations before you choose, so you know what to expect when you arrive.',
    title: 'Know before you go',
    subtitle: 'For customers',
    icon: 'ClipboardDocumentListIcon',
  },
  {
    id: 'stylist',
    label: 'Choice',
    text: 'Pick the stylist or specialist you trust, and keep your favourite salons one tap away for next time.',
    title: 'Choose who styles you',
    subtitle: 'For customers',
    icon: 'UserGroupIcon',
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
            Why Sanwaro
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight">
            Designed for better salon experiences
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
          {values.map((v, i) => (
            <div
              key={v.id}
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} bg-card rounded-2xl border border-border p-6 shadow-card flex flex-col gap-5 hover:shadow-card-hover transition-shadow duration-300`}
            >
              {/* Label (replaces the star row) */}
              <span
                className="text-[11px] font-700 uppercase tracking-widest text-primary"
                style={{ fontWeight: 700 }}
              >
                {v.label}
              </span>

              {/* Statement */}
              <p className="text-sm text-foreground/80 leading-relaxed flex-1">{v.text}</p>

              {/* Title row (replaces the author row) */}
              <div className="flex items-center gap-3 pt-3 border-t border-border">
                <div className="w-10 h-10 rounded-full flex-shrink-0 border-2 border-primary-soft bg-primary-soft flex items-center justify-center">
                  <Icon name={v.icon} size={18} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                    {v.title}
                  </p>
                  <p className="text-xs text-muted-foreground">{v.subtitle}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
