'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

const benefits = [
  {
    icon: 'UserGroupIcon',
    title: 'Reach new customers',
    desc: 'Get discovered by people looking for salons in your area.',
  },
  {
    icon: 'CalendarDaysIcon',
    title: 'Accept online bookings',
    desc: 'Let customers book open slots — fewer calls and missed appointments.',
  },
  {
    icon: 'ClipboardDocumentListIcon',
    title: 'Manage your services',
    desc: 'Add, edit and price your services easily from your dashboard.',
  },
  {
    icon: 'UsersIcon',
    title: 'Manage staff',
    desc: 'Add stylists, set their availability and let customers choose who they want.',
  },
];

export default function BusinessSection() {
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
    <section ref={sectionRef} className="py-16 md:py-24 bg-foreground relative overflow-hidden">
      {/* Noise overlay */}
      <div className="absolute inset-0 noise-overlay" />
      {/* Subtle terracotta glow */}
      <div className="absolute top-0 right-0 w-96 h-96 blob-primary opacity-30 pointer-events-none" />

      <div className="max-w-7xl mx-auto px-5 md:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Left — Image */}
          <div className="relative reveal-on-scroll order-2 lg:order-1">
            <div className="rounded-2xl overflow-hidden aspect-[4/3]">
              <AppImage
                src="https://img.rocket.new/generatedImages/rocket_gen_img_1d83eeddf-1772073748438.png"
                alt="Salon owner reviewing bookings on tablet at reception desk in well-lit modern salon, warm interior"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            {/* Floating pilot offer card */}
            <div className="absolute -bottom-5 -right-4 md:-right-6 glass-warm rounded-2xl p-4 shadow-card-hover">
              <p className="text-xs text-muted-foreground mb-1">Early pilot joining fee</p>
              <p className="text-2xl font-800 text-foreground" style={{ fontWeight: 800 }}>
                ₹0
              </p>
              <p className="text-xs text-success font-600" style={{ fontWeight: 600 }}>
                ₹0 monthly fee during the pilot
              </p>
            </div>
          </div>

          {/* Right — Content */}
          <div className="order-1 lg:order-2 flex flex-col gap-7">
            <div className="reveal-on-scroll">
              <span
                className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
                style={{ fontWeight: 700 }}
              >
                For salon owners
              </span>
              <h2 className="font-display text-section-title text-white tracking-tight leading-tight">
                Own a salon?{' '}
                <span className="italic" style={{ color: 'var(--primary-soft)' }}>
                  Turn empty time into new customers.
                </span>
              </h2>
            </div>

            <p className="text-white/65 text-lg leading-relaxed reveal-on-scroll">
              Join Sanwaro, showcase your services and let nearby customers book you through the app
              — fewer calls, less hassle.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {benefits.map((b, i) => (
                <div
                  key={b.title}
                  className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)} flex items-start gap-3 bg-white/5 rounded-xl p-4 border border-white/10 hover:bg-white/10 transition-colors`}
                >
                  <div className="w-9 h-9 rounded-lg bg-primary-soft/15 flex items-center justify-center flex-shrink-0">
                    <Icon name={b.icon as never} size={18} className="text-primary-soft" />
                  </div>
                  <div>
                    <p className="text-sm font-700 text-white mb-0.5" style={{ fontWeight: 700 }}>
                      {b.title}
                    </p>
                    <p className="text-xs text-white/50 leading-relaxed">{b.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 reveal-on-scroll">
              <Link
                href="/partner/register"
                className="btn-primary px-7 py-3.5 text-sm text-center"
              >
                Join Sanwaro
              </Link>
              <Link
                href="/for-business"
                className="btn-ghost-white px-7 py-3.5 text-sm text-center"
              >
                Learn more
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
