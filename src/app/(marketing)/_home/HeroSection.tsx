'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

const quickLinks = ['Haircut', 'Facial', 'Nails', 'Spa', "Men's Grooming"];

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
                TRUSTED · SALONS · NEAR YOU ·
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
          {/* Left — Text + Search */}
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
              Discover trusted salons near you, compare services and prices, choose your time and
              book without calling.
            </p>

            {/* Search Component */}
            <div className="glass-warm rounded-2xl p-2 max-w-xl mt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex items-center gap-2.5 flex-1 bg-white rounded-xl px-4 py-3.5 border border-border">
                  <Icon name="MapPinIcon" size={18} className="text-primary flex-shrink-0" />
                  <input
                    type="text"
                    placeholder="Mumbai, Delhi, Bengaluru..."
                    className="flex-1 text-sm text-foreground placeholder:text-muted-foreground bg-transparent focus:outline-none search-input"
                    readOnly
                  />
                </div>
                <div className="flex items-center gap-2.5 flex-1 bg-white rounded-xl px-4 py-3.5 border border-border">
                  <Icon
                    name="MagnifyingGlassIcon"
                    size={18}
                    className="text-muted-foreground flex-shrink-0"
                  />
                  <input
                    type="text"
                    placeholder="Search salons, services..."
                    className="flex-1 text-sm text-foreground placeholder:text-muted-foreground bg-transparent focus:outline-none search-input"
                    readOnly
                  />
                </div>
                <Link
                  href="/explore"
                  className="btn-primary px-6 py-3.5 text-sm text-center flex-shrink-0 rounded-xl"
                >
                  Search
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
                  key={tag}
                  href="/explore"
                  className="tag-pill bg-white/15 text-white/85 hover:bg-white/25 transition-colors border border-white/20 cursor-pointer"
                >
                  {tag}
                </Link>
              ))}
            </div>
          </div>

          {/* Right — Floating UI Cards */}
          <div className="lg:col-span-5 hidden lg:flex flex-col items-end gap-4 pb-6">
            {/* Rating card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float"
              style={{ animationDelay: '0s' }}
            >
              <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 border-2 border-white/60">
                <AppImage
                  src="https://images.unsplash.com/photo-1595475716260-0f2c35f5a40f"
                  alt="Priya Sharma, satisfied salon customer smiling"
                  width={40}
                  height={40}
                  className="object-cover w-full h-full"
                />
              </div>
              <div>
                <div className="flex items-center gap-1 mb-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <svg key={s} width="12" height="12" viewBox="0 0 24 24" className="star-filled">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  ))}
                  <span
                    className="text-sm font-700 text-foreground ml-1"
                    style={{ fontWeight: 700 }}
                  >
                    4.9
                  </span>
                </div>
                <p className="text-xs text-muted-foreground font-500" style={{ fontWeight: 500 }}>
                  Priya · Andheri, Mumbai
                </p>
              </div>
            </div>

            {/* Available today card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float-alt"
              style={{ animationDelay: '0.5s' }}
            >
              <div className="w-9 h-9 rounded-full bg-success-soft flex items-center justify-center flex-shrink-0">
                <Icon name="CalendarDaysIcon" size={18} className="text-success" />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                  Available today
                </p>
                <p className="text-xs text-muted-foreground">3 slots open · from ₹299</p>
              </div>
            </div>

            {/* Distance card */}
            <div
              className="glass-warm rounded-2xl px-5 py-4 flex items-center gap-3.5 animate-float"
              style={{ animationDelay: '1s' }}
            >
              <div className="w-9 h-9 rounded-full bg-primary-soft flex items-center justify-center flex-shrink-0">
                <Icon name="MapPinIcon" size={18} className="text-primary" />
              </div>
              <div>
                <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                  1.2 km away
                </p>
                <p className="text-xs text-muted-foreground">Glamour Studio · Bandra</p>
              </div>
            </div>

            {/* Stats pill */}
            <div className="glass-dark-warm rounded-full px-5 py-2.5 flex items-center gap-4">
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  500+
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">Salons</p>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  12 Cities
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">Covered</p>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <div className="text-center">
                <p className="text-sm font-800 text-white" style={{ fontWeight: 800 }}>
                  50K+
                </p>
                <p className="text-[10px] text-white/60 uppercase tracking-wide">Bookings</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
