'use client';

import React, { useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';

const reasons = [
  {
    icon: 'UserGroupIcon',
    title: 'Reach new customers',
    desc: 'Thousands of people search for salons in their area every day. Be visible when it matters most.',
    stat: '10x',
    statLabel: 'more discovery',
  },
  {
    icon: 'CalendarDaysIcon',
    title: 'Accept appointments online',
    desc: 'Your calendar fills up automatically. No missed calls, no double bookings, no manual follow-up.',
    stat: '3hrs',
    statLabel: 'saved per day',
  },
  {
    icon: 'ClipboardDocumentListIcon',
    title: 'Manage services',
    desc: 'Add your full service menu with prices. Customers know exactly what to expect before they arrive.',
    stat: '100%',
    statLabel: 'transparent pricing',
  },
  {
    icon: 'UsersIcon',
    title: 'Manage staff',
    desc: 'Add each stylist with their skills and working hours. Customers can request their favourite.',
    stat: '↑47',
    statLabel: 'avg. bookings/month',
  },
  {
    icon: 'GlobeAltIcon',
    title: 'Build your online presence',
    desc: 'Your salon gets a dedicated profile page with photos, services, reviews and location — shareable anywhere.',
    stat: '★4.8',
    statLabel: 'avg. rating',
  },
];

export default function WhySanwaroSection() {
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
        <div className="text-center mb-14 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Why Sanwaro
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight mb-3">
            Everything you need to grow
          </h2>
          <p className="text-muted-foreground text-lg max-w-lg mx-auto">
            One platform. No technical skills required. Start getting bookings in under an hour.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
          {reasons.map((r, i) => (
            <div
              key={r.title}
              className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)} bg-card rounded-2xl border border-border p-6 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 flex flex-col gap-4`}
            >
              <div className="flex items-start justify-between">
                <div className="w-11 h-11 rounded-xl bg-primary-soft flex items-center justify-center">
                  <Icon name={r.icon as never} size={22} className="text-primary" />
                </div>
                <div className="text-right">
                  <p className="text-xl font-800 text-primary" style={{ fontWeight: 800 }}>
                    {r.stat}
                  </p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                    {r.statLabel}
                  </p>
                </div>
              </div>
              <div>
                <h3 className="text-base font-700 text-foreground mb-2" style={{ fontWeight: 700 }}>
                  {r.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{r.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
