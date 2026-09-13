'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

const quickLinks = [
  { label: 'Haircut', href: '/services#haircuts' },
  { label: 'Facial', href: '/services#facial-skin' },
  { label: 'Nails', href: '/services#nails' },
  { label: 'Spa', href: '/services#spa-wellness' },
  { label: "Men's Grooming", href: '/services#beard-grooming' },
];

export default function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const handleMouseMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      const blob1 = el.querySelector<HTMLElement>('.hero-blob-1');
      const blob2 = el.querySelector<HTMLElement>('.hero-blob-2');
      if (blob1) {
        blob1.style.transform = `translate(${x * 30}px, ${y * 20}px)`;
      }
      if (blob2) {
        blob2.style.transform = `translate(${x * -20}px, ${y * 30}px)`;
      }
    };
    el.addEventListener('mousemove', handleMouseMove);
    return () => el.removeEventListener('mousemove', handleMouseMove);
  }, []);

  return (
    <section
      ref={heroRef}
      className="relative min-h-screen flex items-end overflow-hidden"
      style={{ minHeight: '100svh' }}
    >
      {/* Full-bleed background image */}
      <div className="absolute inset-0 z-0">
        <AppImage
          src="https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png"
          alt="Warm-lit professional salon interior with styling chairs and mirrors, rich wood tones, atmospheric golden lighting"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />

        {/* Warm gradient scrim — bottom-heavy for text legibility */}
        <div className="absolute inset-0 warm-gradient-overlay" />
        {/* Terracotta side tint */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-transparent" />
      </div>

      {/* Noise texture overlay */}
      <div className="absolute inset-0 z-[1] noise-overlay" />

      {/* Rotating badge — desktop only */}
      <div className="absolute top-28 right-10 z-20 hidden lg:block pointer-events-none">
        <div className="relative w-28 h-28 flex items-center justify-center">
          <svg className="animate-rotate-badge w-full h-full" viewBox="0 0 100 100">
            <path
              id="badgePath"
              d="M 50,50 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0"
              fill="transparent"
            />

            <text
              fontSize="9"
              fontFamily="DM Sans"
              fontWeight="700"
              letterSpacing="3px"
              fill="rgba(255,255,255,0.75)"
            >
              <textPath href="#badgePath" startOffset="0%">
                DISCOVER · CHOOSE · BOOK ·
              </textPath>
            </text>
          </svg>
          <div className="absolute w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm border border-white/25 flex items-center justify-center">
            <Icon name="SparklesIcon" size={18} className="text-gold" variant="solid" />
          </div>
        </div>
      </div>

      {/* Hero content */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-5 md:px-8 pb-14 pt-36 md:pb-20 md:pt-40">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-end">
          {/* Left — Text + Actions */}
          <div className="lg:col-span-7 flex flex-col gap-7">
            {/* Eyebrow */}
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse-gold" />
              <span
                className="text-xs font-700 uppercase tracking-widest text-white/70"
                style={{ fontWeight: 700 }}
              >
                Beauty & grooming, made easier.
              </span>
            </div>

            {/* Headline */}
            <h1 className="font-display text-hero-xl text-white leading-[1.05] tracking-tight text-balance">
              Your next salon visit,{' '}
              <span className="italic" style={{ color: 'var(--primary-soft)' }}>
                booked in minutes.
              </span>
            </h1>

            {/* Supporting copy */}
            <p
              className="text-white/75 text-lg md:text-xl leading-relaxed max-w-lg font-400"
              style={{ fontWeight: 400 }}
            >
              Discover salons near you, compare services, choose your stylist and book without
              calling — all in the Sanwaro app.
            </p>

            {/* Primary actions (same glass panel that previously held the web search) */}
            <div className="glass-warm rounded-2xl p-2 max-w-xl mt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <Link
                  href="/download"
                  className="btn-primary flex-1 flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm text-center rounded-xl"
                >
                  <Icon
                    name="DevicePhoneMobileIcon"
                    size={18}
                    className="text-white flex-shrink-0"
                  />
                  Get the Sanwaro App
                </Link>
                <Link
                  href="/for-business"
                  className="flex-1 flex items-center justify-center gap-2.5 bg-white rounded-xl px-4 py-3.5 border border-border text-sm font-700 text-foreground hover:text-primary transition-colors"
                  style={{ fontWeight: 700 }}
                >
                  <Icon
                    name="BuildingStorefrontIcon"
                    size={18}
                    className="text-primary flex-shrink-0"
                  />
                  For Salon Owners
                </Link>
              </div>
            </div>

            {/* Quick Links */}
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-xs text-white/50 font-500 mr-1" style={{ fontWeight: 500 }}>
                Popular:
              </span>
              {quickLinks.map((tag) => (
                <Link
                  key={tag.label}
                  href={tag.href}
                  className="tag-pill bg-white/15 text-white/85 hover:bg-white/25 transition-colors border border-white/20 cursor-pointer"
                >
                  {tag.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Right — Floating UI Cards */}
          <div className="lg:col-span-5 hidden lg:flex flex-col items-end gap-4 pb-6">
            {/* Stylist card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float"
              style={{ animationDelay: '0s' }}
            >
              <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-white/60">
                <AppImage
                  src="https://images.unsplash.com/photo-1595475716260-0f2c35f5a40f"
                  alt="Smiling person at a salon"
                  width={40}
                  height={40}
                  className="object-cover w-full h-full"
                />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground mb-0.5" style={{ fontWeight: 700 }}>
                  Choose your stylist
                </p>
                <p className="text-xs text-muted-foreground font-500" style={{ fontWeight: 500 }}>
                  See each salon&apos;s team
                </p>
              </div>
            </div>

            {/* Time card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float-alt"
              style={{ animationDelay: '0.5s' }}
            >
              <div className="w-9 h-9 rounded-full bg-success-soft flex items-center justify-center flex-shrink-0">
                <Icon name="CalendarDaysIcon" size={18} className="text-success" />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                  Pick a time that suits you
                </p>
                <p className="text-xs text-muted-foreground">Book in a few taps, no calls</p>
              </div>
            </div>

            {/* Nearby card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float"
              style={{ animationDelay: '1s' }}
            >
              <div className="w-9 h-9 rounded-full bg-primary-soft flex items-center justify-center flex-shrink-0">
                <Icon name="MapPinIcon" size={18} className="text-primary" />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                  Salons near you
                </p>
                <p className="text-xs text-muted-foreground">Local studios, barbers &amp; spas</p>
              </div>
            </div>

            {/* Steps pill */}
            <div className="glass-dark-warm rounded-full px-5 py-2.5 flex items-center gap-4">
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  Discover
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">Nearby</p>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  Choose
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">Your stylist</p>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  Book
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">In the app</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
