import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import BusinessHero from './components/BusinessHero';
import WhySanwaroSection from './components/WhySanwaroSection';
import BusinessHowItWorks from './components/BusinessHowItWorks';
import PricingSection from './components/PricingSection';
import BusinessFaqSection from './components/BusinessFaqSection';
import BusinessFinalCta from './components/BusinessFinalCta';

export const metadata = {
  title: 'For Business — Sanwaro | List Your Salon',
  description: 'Join Sanwaro and reach customers actively searching for beauty and grooming services near them. Free to join during our pilot.',
};

export default function ForBusinessPage() {
  return (
    <>
      <Header />
      <main>
        <BusinessHero />
        <WhySanwaroSection />
        <BusinessHowItWorks />
        <PricingSection />
        <BusinessFaqSection />
        <BusinessFinalCta />
      </main>
      <Footer />
    </>
  );
}