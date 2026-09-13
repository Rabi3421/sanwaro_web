import React from 'react';
import type { Metadata } from 'next';
import CtaBand from '@/components/marketing/CtaBand';
import PartnerCtaBand from '@/components/marketing/PartnerCtaBand';
import StoreBadges from '@/components/marketing/StoreBadges';
import DownloadHero from './_components/DownloadHero';
import AppJourney from './_components/AppJourney';
import AppDetails from './_components/AppDetails';

export const metadata: Metadata = {
  title: 'Get the Sanwaro App — Discover. Choose. Book.',
  description:
    'The Sanwaro app helps you discover salons, beauty studios and grooming professionals, choose your service and stylist, and book in a few taps. Coming soon to iOS and Android.',
};

export default function DownloadPage() {
  return (
    <main>
      <DownloadHero />
      <AppJourney />
      <AppDetails />
      <PartnerCtaBand />
      <CtaBand
        eyebrow="Coming soon"
        title={
          <>
            Beauty and grooming, <span className="italic text-primary">booked your way.</span>
          </>
        }
        description="Sanwaro is on its way to iOS and Android. Store links will appear on this page as soon as the app is live."
      >
        <StoreBadges size="lg" />
      </CtaBand>
    </main>
  );
}
