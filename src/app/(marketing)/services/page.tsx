import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import CtaBand from '@/components/marketing/CtaBand';
import PartnerCtaBand from '@/components/marketing/PartnerCtaBand';
import PhotoHero from '@/components/marketing/PhotoHero';
import RevealSection from '@/components/marketing/RevealSection';
import SectionHeading from '@/components/marketing/SectionHeading';
import { serviceCategoryBySlug as category } from '@/data/serviceCategories';
import AppBookingStrip from './_components/AppBookingStrip';
import CategoryCard from './_components/CategoryCard';
import CategoryFeature from './_components/CategoryFeature';
import CategoryNav from './_components/CategoryNav';

export const metadata: Metadata = {
  title: 'Services — Sanwaro',
  description:
    'Haircuts, colour, facials, nails, spa, makeup, bridal and more — the beauty and grooming services you will be able to discover and book in the Sanwaro app.',
};

export default function ServicesPage() {
  return (
    <main>
      <PhotoHero
        eyebrow="Services on Sanwaro"
        title={
          <>
            Every look, every ritual. <span className="italic text-primary-soft">One app.</span>
          </>
        }
        description="From a quick beard trim to bridal mornings, Sanwaro brings together the beauty and grooming services people book most — ready to discover and book from your phone."
        image={{
          src: 'https://images.unsplash.com/photo-1582095133179-bfd08e2fc6b3?w=2000&q=80',
          alt: "Stylist pinning and curling a client's hair",
        }}
        actions={
          <>
            <Link href="/download" className="btn-primary px-8 py-4 text-center text-base">
              Get the Sanwaro App
            </Link>
            <a href="#categories" className="btn-ghost-white px-8 py-4 text-center text-base">
              Browse categories
            </a>
          </>
        }
      />

      <CategoryNav />

      <section id="categories" className="section-padding scroll-mt-28 bg-background">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <RevealSection as="div">
            <SectionHeading
              align="center"
              eyebrow="Ten categories"
              title={
                <>
                  Hair, skin, nails{' '}
                  <span className="italic text-primary">and everything in between</span>
                </>
              }
              description="Each salon on Sanwaro lists its own services, prices and team, so what's on offer varies from place to place. Here's what you'll be able to explore."
            />
          </RevealSection>

          <div className="mt-16 flex flex-col gap-20 md:mt-20 md:gap-28">
            <CategoryFeature category={category.haircuts} index={1} />

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <CategoryCard category={category['hair-styling']} index={2} />
              <CategoryCard category={category['hair-colour']} index={3} />
            </div>

            <CategoryFeature category={category['beard-grooming']} index={4} reverse />

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <CategoryCard category={category['facial-skin']} index={5} />
              <CategoryCard category={category.nails} index={6} />
              <CategoryCard
                category={category['beauty-treatments']}
                index={7}
                className="sm:col-span-2 lg:col-span-1"
              />
            </div>

            <CategoryFeature category={category['spa-wellness']} index={8} />

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <CategoryCard category={category.makeup} index={9} />
              <CategoryCard category={category.bridal} index={10} />
            </div>
          </div>
        </div>
      </section>

      <AppBookingStrip />
      <PartnerCtaBand />

      <CtaBand
        eyebrow="Get the app"
        title={
          <>
            Your next look <span className="italic text-primary">starts in the app.</span>
          </>
        }
        description="Discover salons near you, choose your stylist and book without calling. The Sanwaro app is launching soon."
      >
        <Link
          href="/download"
          className="btn-primary w-full px-8 py-4 text-center text-base sm:w-auto"
        >
          Get the Sanwaro App
        </Link>
        <Link
          href="/for-business"
          className="btn-outline w-full px-8 py-4 text-center text-base sm:w-auto"
        >
          Own a salon? Join Sanwaro
        </Link>
      </CtaBand>
    </main>
  );
}
