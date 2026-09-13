'use client';

import React, { useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';

const steps = [
  {
    number: '01',
    icon: 'BuildingStorefrontIcon',
    title: 'Create your salon profile',
    desc: 'Add your salon name, photos, location and a brief description. Takes under 10 minutes.',
  },
  {
    number: '02',
    icon: 'ClipboardDocumentListIcon',
    title: 'Add services and staff',
    desc: 'List your services with prices and duration. Add your stylists with their specialties.',
  },
  {
    number: '03',
    icon: 'CalendarDaysIcon',
    title: 'Set your availability',
    desc: 'Define your working hours. Customers can only book in your open slots — you stay in control.',
  },
  {
    number: '04',
    icon: 'BanknotesIcon',
    title: 'Start receiving bookings',
    desc: 'Go live and watch bookings come in. Get notified instantly for every new appointment.',
  },
];

export default function BusinessHowItWorks() {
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
    <section
      ref={sectionRef}
      id="how-it-works"
      className="section-padding bg-cream relative overflow-hidden"
    >
      <div className="blob-primary absolute -top-20 -right-20 w-72 h-72 pointer-events-none opacity-50" />

      <div className="max-w-7xl mx-auto px-5 md:px-8 relative z-10">
        <div className="text-center mb-14 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Getting started
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight">
            How it works for salons
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step, i) => (
            <div
              key={step.number}
              className={`reveal-on-scroll reveal-on-scroll-delay-${i + 1} relative group`}
            >
              {i < steps.length - 1 && (
                <div className="hidden lg:block absolute top-10 left-full w-full h-px bg-border z-0 -translate-x-6" />
              )}
              <div className="relative z-10 bg-card rounded-2xl p-6 border border-border shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 h-full flex flex-col gap-4">
                <span
                  className="text-xs font-800 text-primary/40 tracking-widest"
                  style={{ fontWeight: 800 }}
                >
                  {step.number}
                </span>
                <div className="w-12 h-12 rounded-xl bg-primary-soft flex items-center justify-center group-hover:bg-primary transition-colors duration-300">
                  <Icon
                    name={step.icon as never}
                    size={22}
                    className="text-primary group-hover:text-white transition-colors duration-300"
                  />
                </div>
                <div>
                  <h3
                    className="text-base font-700 text-foreground mb-2"
                    style={{ fontWeight: 700 }}
                  >
                    {step.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
