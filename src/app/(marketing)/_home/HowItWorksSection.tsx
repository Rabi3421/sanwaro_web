'use client';

import React, { useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';

const steps = [
  {
    number: '01',
    icon: 'MagnifyingGlassIcon',
    title: 'Discover',
    description:
      'Search salons near you by service, price or rating. Browse photos and read real reviews.',
  },
  {
    number: '02',
    icon: 'ClipboardDocumentListIcon',
    title: 'Choose',
    description:
      'Pick your service, select a stylist and see live availability — all in one place.',
  },
  {
    number: '03',
    icon: 'CalendarDaysIcon',
    title: 'Book',
    description:
      'Confirm your slot in seconds. No calls, no waiting. Instant booking confirmation.',
  },
  {
    number: '04',
    icon: 'SparklesIcon',
    title: 'Get ready',
    description:
      'Show up, sit back and enjoy. Your stylist is ready for you, exactly when you arrive.',
  },
];

export default function HowItWorksSection() {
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
      { threshold: 0.1 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="section-padding bg-cream relative overflow-hidden">
      {/* Decorative blobs */}
      <div className="blob-primary absolute -top-20 -left-20 w-80 h-80 pointer-events-none" />
      <div className="blob-accent absolute -bottom-20 -right-20 w-96 h-96 pointer-events-none" />

      <div className="max-w-7xl mx-auto px-5 md:px-8 relative z-10">
        <div className="text-center mb-14 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Simple steps
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight mb-3">
            How Sanwaro works
          </h2>
          <p className="text-muted-foreground text-lg max-w-md mx-auto">
            From discovery to appointment — it takes under 2 minutes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {steps.map((step, i) => (
            <div
              key={step.number}
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} relative group`}
            >
              {/* Connector line — desktop only */}
              {i < steps.length - 1 && (
                <div className="hidden lg:block absolute top-8 left-full w-full h-px bg-border z-0 -translate-x-4" />
              )}

              <div className="relative z-10 bg-card rounded-2xl p-6 border border-border shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 h-full">
                {/* Number */}
                <span
                  className="text-xs font-800 text-primary/40 tracking-widest block mb-4"
                  style={{ fontWeight: 800 }}
                >
                  {step.number}
                </span>
                {/* Icon */}
                <div className="w-12 h-12 rounded-xl bg-primary-soft flex items-center justify-center mb-4 group-hover:bg-primary transition-colors duration-300">
                  <Icon
                    name={step.icon as never}
                    size={22}
                    className="text-primary group-hover:text-white transition-colors duration-300"
                  />
                </div>
                <h3 className="text-lg font-700 text-foreground mb-2" style={{ fontWeight: 700 }}>
                  {step.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
