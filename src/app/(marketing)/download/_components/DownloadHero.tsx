import React from 'react';
import Icon from '@/components/ui/AppIcon';
import RevealSection from '@/components/marketing/RevealSection';
import StoreBadges from '@/components/marketing/StoreBadges';
import QrPlaceholder from '@/components/marketing/QrPlaceholder';
import PhoneFrame from '@/components/marketing/phone/PhoneFrame';
import {
  AppointmentsScreen,
  DiscoverScreen,
  SalonScreen,
} from '@/components/marketing/phone/screens';

export default function DownloadHero() {
  return (
    <RevealSection
      stagger={120}
      className="relative overflow-hidden bg-cream pb-16 pt-28 md:pb-24 md:pt-36"
    >
      <div className="blob-accent pointer-events-none absolute right-0 top-0 h-96 w-96 opacity-60" />
      <div className="blob-primary pointer-events-none absolute bottom-0 left-0 h-72 w-72 opacity-40" />

      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-5 md:px-8 lg:grid-cols-12 lg:gap-10">
        {/* Copy + store actions (first on mobile) */}
        <div className="flex flex-col gap-7 lg:col-span-6">
          <div className="reveal-on-scroll flex items-center gap-2.5">
            <div className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse-gold" />
            <span className="text-xs font-bold uppercase tracking-widest text-primary">
              The Sanwaro app · Coming soon
            </span>
          </div>
          <h1 className="reveal-on-scroll font-display text-hero-xl leading-[1.05] tracking-tight text-foreground text-balance">
            Discover. Choose. <span className="italic text-primary">Book.</span>
          </h1>
          <p className="reveal-on-scroll max-w-lg text-lg leading-relaxed text-muted-foreground md:text-xl">
            Find salons, beauty studios and grooming professionals near you, pick the service and
            stylist you want, and book in a few taps — no calls needed.
          </p>

          <div className="reveal-on-scroll flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
            {/* Desktop visitors can't install from the page, so the QR slot leads there. */}
            <QrPlaceholder className="hidden lg:flex" />
            <div className="flex flex-col gap-3">
              <StoreBadges size="lg" className="lg:flex-col lg:flex-nowrap" />
            </div>
          </div>
          <p className="reveal-on-scroll flex items-start gap-2 text-sm text-muted-foreground">
            <Icon
              name="ClockIcon"
              size={16}
              className="mt-0.5 flex-shrink-0 text-primary"
              aria-hidden="true"
            />
            Not on the stores yet — download links will appear here the day Sanwaro launches.
          </p>
        </div>

        {/* Phone previews */}
        <div className="reveal-on-scroll lg:col-span-6">
          <div className="relative mx-auto flex max-w-md justify-center sm:h-[640px] sm:items-center">
            <PhoneFrame
              size="sm"
              label="App preview: a salon page with stylists and services"
              className="absolute left-0 top-16 hidden -rotate-6 sm:block"
            >
              <SalonScreen />
            </PhoneFrame>
            <PhoneFrame
              size="sm"
              label="App preview: upcoming bookings with a reminder"
              className="absolute right-0 top-24 hidden rotate-6 sm:block"
            >
              <AppointmentsScreen />
            </PhoneFrame>
            <PhoneFrame
              size="lg"
              label="App preview: discovering salons near you"
              className="relative z-10"
            >
              <DiscoverScreen />
            </PhoneFrame>

            <div className="glass-warm absolute -right-2 bottom-20 z-20 hidden items-center gap-3 rounded-2xl px-4 py-3 shadow-card-hover animate-float sm:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-success-soft">
                <Icon
                  name="CheckCircleIcon"
                  size={18}
                  className="text-success"
                  aria-hidden="true"
                />
              </span>
              <span>
                <span className="block text-sm font-bold text-foreground">Booking confirmed</span>
                <span className="block text-xs text-muted-foreground">Hair Spa · Wed, 3:30 PM</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </RevealSection>
  );
}
