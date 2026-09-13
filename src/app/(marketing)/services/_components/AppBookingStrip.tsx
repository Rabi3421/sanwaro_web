import React from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import RevealSection from '@/components/marketing/RevealSection';
import SectionHeading from '@/components/marketing/SectionHeading';
import PhoneFrame from '@/components/marketing/phone/PhoneFrame';
import { SalonScreen } from '@/components/marketing/phone/screens';

const points = [
  'Service menus with durations and prices set by each salon',
  'Choose a stylist, or leave it to the salon',
  'Reminders before your appointment',
];

/** Bridges the category showcase to the app: how services are booked. */
export default function AppBookingStrip() {
  return (
    <RevealSection stagger={120} className="section-padding relative overflow-hidden bg-cream">
      <div className="blob-accent pointer-events-none absolute right-0 top-0 h-96 w-96 opacity-60" />
      <div className="blob-primary pointer-events-none absolute bottom-0 left-0 h-64 w-64 opacity-40" />

      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-5 md:px-8 lg:grid-cols-2 lg:gap-20">
        <div className="flex flex-col gap-7">
          <SectionHeading
            eyebrow="In the Sanwaro app"
            title={
              <>
                See the menu. <span className="italic text-primary">Pick your stylist.</span> Book.
              </>
            }
            description="Every salon's services and team in one place — so you can choose with confidence and book a time that suits you."
          />
          <ul className="reveal-on-scroll flex flex-col gap-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-base text-foreground">
                <Icon
                  name="CheckCircleIcon"
                  size={20}
                  aria-hidden="true"
                  className="flex-shrink-0 text-success"
                />
                {point}
              </li>
            ))}
          </ul>
          <div className="reveal-on-scroll">
            <Link
              href="/download"
              className="btn-primary inline-block px-8 py-4 text-center text-base"
            >
              Get the Sanwaro App
            </Link>
          </div>
        </div>

        <div className="reveal-on-scroll flex justify-center">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-soft"
            />
            <PhoneFrame
              size="lg"
              label="App preview: a salon page with stylists and services"
              className="relative"
            >
              <SalonScreen />
            </PhoneFrame>
          </div>
        </div>
      </div>
    </RevealSection>
  );
}
