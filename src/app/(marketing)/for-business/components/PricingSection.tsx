'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ctaLinks } from '@/config/navigation';
import Icon from '@/components/ui/AppIcon';

const features = [
  'Salon listing on Sanwaro',
  'Full service menu with prices',
  'Staff profiles and availability',
  'Online booking for customers',
  'Business profile page',
  'Customer discovery',
  'Booking notifications',
  'Basic analytics',
];

export default function PricingSection() {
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
      { threshold: 0.2 }
    );
    if (sectionRef?.current) observer?.observe(sectionRef?.current);
    return () => observer?.disconnect();
  }, []);

  return (
    <section ref={sectionRef} id="join" className="section-padding bg-background">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="text-center mb-12 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Pricing
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight mb-3">
            Simple. Fair. No surprises.
          </h2>
          <p className="text-muted-foreground text-lg max-w-md mx-auto">
            We only want to earn when we help your business grow.
          </p>
        </div>

        <div className="max-w-lg mx-auto reveal-on-scroll">
          <div className="relative bg-card rounded-3xl border-2 border-primary shadow-card-hover overflow-hidden">
            {/* Top badge */}
            <div className="terracotta-gradient px-6 py-4 flex items-center justify-between">
              <div>
                <p
                  className="text-white/70 text-xs uppercase tracking-widest font-700"
                  style={{ fontWeight: 700 }}
                >
                  Early Partner Plan
                </p>
                <p className="text-white text-sm font-500 mt-0.5" style={{ fontWeight: 500 }}>
                  Pilot programme · Limited spots
                </p>
              </div>
              <div className="bg-white/20 backdrop-blur-sm rounded-full px-3 py-1">
                <p className="text-white text-xs font-700" style={{ fontWeight: 700 }}>
                  🚀 Pilot
                </p>
              </div>
            </div>

            {/* Price */}
            <div className="px-8 py-8 border-b border-border">
              <div className="flex items-end gap-2 mb-2">
                <span
                  className="font-display text-6xl font-900 text-foreground"
                  style={{ fontWeight: 900 }}
                >
                  ₹0
                </span>
                <div className="pb-3">
                  <p className="text-sm text-muted-foreground">joining fee</p>
                  <p className="text-sm text-muted-foreground">₹0/month during pilot</p>
                </div>
              </div>
              <p
                className="text-sm text-success font-600 flex items-center gap-1.5"
                style={{ fontWeight: 600 }}
              >
                <Icon name="CheckCircleIcon" size={16} className="text-success" />
                No credit card required
              </p>
            </div>

            {/* Features */}
            <div className="px-8 py-6">
              <p
                className="text-xs font-700 uppercase tracking-widest text-muted-foreground mb-4"
                style={{ fontWeight: 700 }}
              >
                Everything included
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {features?.map((f) => (
                  <div key={f} className="flex items-center gap-2.5 text-sm text-foreground">
                    <Icon name="CheckCircleIcon" size={16} className="text-success flex-shrink-0" />
                    {f}
                  </div>
                ))}
              </div>
            </div>

            {/* CTA */}
            <div className="px-8 pb-8">
              <Link
                href={ctaLinks.joinPartner.href}
                className="btn-primary w-full py-4 text-base text-center block"
              >
                Join the pilot
              </Link>
              <p className="text-xs text-muted-foreground text-center mt-3">
                Limited to early partners · Apply now before spots fill
              </p>
            </div>
          </div>

          {/* Note */}
          <p className="text-center text-sm text-muted-foreground mt-6 italic">
            &quot;We only want to earn when we help your business grow.&quot;
          </p>
        </div>
      </div>
    </section>
  );
}
