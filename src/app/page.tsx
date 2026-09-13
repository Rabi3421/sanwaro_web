import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import HeroSection from './components/HeroSection';
import ServicesSection from './components/ServicesSection';
import NearbySalonsSection from './components/NearbySalonsSection';
import HowItWorksSection from './components/HowItWorksSection';
import PromoBannerSection from './components/PromoBannerSection';
import TopRatedSection from './components/TopRatedSection';
import BusinessSection from './components/BusinessSection';
import AppSection from './components/AppSection';
import TestimonialsSection from './components/TestimonialsSection';
import FinalCtaSection from './components/FinalCtaSection';

export default function HomePage() {
  return (
    <>
      <Header />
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
      <Footer />
    </>
  );
}