'use client';

import React from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';

export default function BusinessHero() {
  return (
    <section className="relative min-h-[90vh] flex items-end overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 z-0">
        <AppImage
          src="https://img.rocket.new/generatedImages/rocket_gen_img_1d83eeddf-1772073748438.png"
          alt="Professional salon owner reviewing tablet at well-lit reception desk, warm tones, modern interior, dark atmospheric background"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-5 md:px-8 pb-16 pt-36 md:pb-24">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2.5 mb-6">
            <div className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse-gold" />
            <span
              className="text-xs font-700 uppercase tracking-widest text-white/65"
              style={{ fontWeight: 700 }}
            >
              For salon owners
            </span>
          </div>

          <h1 className="font-display text-hero-xl text-white leading-tight tracking-tight mb-6">
            More bookings.{' '}
            <span className="italic" style={{ color: 'var(--primary-soft)' }}>
              Less empty time.
            </span>
          </h1>

          <p className="text-white/75 text-xl leading-relaxed mb-10 max-w-xl">
            Put your salon on Sanwaro and reach customers actively looking for beauty and grooming
            services nearby — without spending on ads.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 mb-12">
            <Link href="#join" className="btn-primary px-8 py-4 text-base text-center">
              Join Sanwaro
            </Link>
            <Link href="#how-it-works" className="btn-ghost-white px-8 py-4 text-base text-center">
              See how it works
            </Link>
          </div>

          {/* Quick stats */}
          <div className="flex flex-wrap gap-6">
            {[
              { value: '500+', label: 'Salons listed' },
              { value: '50K+', label: 'Bookings made' },
              { value: '12', label: 'Cities covered' },
            ]?.map((stat) => (
              <div key={stat?.label} className="flex items-center gap-3">
                <div className="w-px h-8 bg-white/20" />
                <div>
                  <p className="text-xl font-800 text-white" style={{ fontWeight: 800 }}>
                    {stat?.value}
                  </p>
                  <p className="text-xs text-white/50 uppercase tracking-wide">{stat?.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
