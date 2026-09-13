import React from 'react';
import FeatureCard from '@/components/marketing/FeatureCard';
import RevealSection from '@/components/marketing/RevealSection';
import SectionHeading from '@/components/marketing/SectionHeading';

const details = [
  {
    icon: 'HeartIcon',
    title: 'Favourites',
    description: 'Save salons you love so rebooking is quick.',
  },
  {
    icon: 'BellAlertIcon',
    title: 'Reminders & updates',
    description: 'Get a nudge before your appointment and a heads-up if anything changes.',
  },
  {
    icon: 'ArrowPathIcon',
    title: 'Reschedule or cancel',
    description: "Change plans from the app, in line with each salon's policy.",
  },
  {
    icon: 'UserGroupIcon',
    title: 'Your choice of stylist',
    description: 'Book the person you trust, not just the next free chair.',
  },
  {
    icon: 'ClipboardDocumentListIcon',
    title: 'Clear service menus',
    description: 'See what each salon offers and how long every service takes.',
  },
  {
    icon: 'StarIcon',
    title: 'Feedback after visits',
    description: 'Share how your appointment went to help others choose.',
  },
];

export default function AppDetails() {
  return (
    <RevealSection stagger={90} className="section-padding relative overflow-hidden bg-cream">
      <div className="blob-primary pointer-events-none absolute -left-20 -top-20 h-80 w-80" />
      <div className="relative z-10 mx-auto max-w-7xl px-5 md:px-8">
        <SectionHeading
          align="center"
          eyebrow="Thoughtful details"
          title={
            <>
              Small things that make it <span className="italic text-primary">easier</span>
            </>
          }
          className="mb-14"
        />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {details.map((detail) => (
            <div key={detail.title} className="reveal-on-scroll">
              <FeatureCard {...detail} />
            </div>
          ))}
        </div>
      </div>
    </RevealSection>
  );
}
