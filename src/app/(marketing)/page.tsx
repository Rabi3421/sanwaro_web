import React from 'react';
import HeroSection from './_home/HeroSection';
import ServicesSection from './_home/ServicesSection';
import NearbySalonsSection from './_home/NearbySalonsSection';
import HowItWorksSection from './_home/HowItWorksSection';
import PromoBannerSection from './_home/PromoBannerSection';
import TopRatedSection from './_home/TopRatedSection';
import BusinessSection from './_home/BusinessSection';
import AppSection from './_home/AppSection';
import TestimonialsSection from './_home/TestimonialsSection';
import FinalCtaSection from './_home/FinalCtaSection';

export default function HomePage() {
  return (
    <main>
      <HeroSection />
      <ServicesSection />
      <NearbySalonsSection />
      <HowItWorksSection />
      <PromoBannerSection />
      <TopRatedSection />
      <BusinessSection />
      <AppSection />
      <TestimonialsSection />
      <FinalCtaSection />
    </main>
  );
}
