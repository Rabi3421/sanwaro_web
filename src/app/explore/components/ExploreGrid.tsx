'use client';

import React, { useEffect, useRef } from 'react';
import SalonCard, { SalonCardProps } from '@/app/components/SalonCard';

const allSalons: SalonCardProps[] = [
{
  id: 'e1',
  name: 'Glamour Studio',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png",
  imageAlt: 'Bright modern salon interior with white styling chairs, large mirrors, warm lighting',
  rating: 4.8,
  reviewCount: 312,
  location: 'Bandra West, Mumbai',
  distance: '1.2 km',
  startingPrice: 299,
  isOpen: true,
  tags: ['Haircut', 'Colour', 'Spa']
},
{
  id: 'e2',
  name: 'The Barber Room',
  image: "https://images.unsplash.com/photo-1442595449221-4697415c7fe0",
  imageAlt: 'Vintage-style barber shop with leather chairs, wooden shelves, masculine interior',
  rating: 4.9,
  reviewCount: 198,
  location: 'Koramangala, Bengaluru',
  distance: '0.8 km',
  startingPrice: 349,
  isOpen: true,
  tags: ["Men's Grooming", 'Beard', 'Haircut']
},
{
  id: 'e3',
  name: 'Lotus Beauty Parlour',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_49723b51a-1788967694347.png",
  imageAlt: 'Elegant beauty parlour with soft lighting, professional styling stations',
  rating: 4.7,
  reviewCount: 445,
  location: 'Lajpat Nagar, Delhi',
  distance: '2.1 km',
  startingPrice: 499,
  isOpen: false,
  tags: ['Facial', 'Nails', 'Waxing']
},
{
  id: 'e4',
  name: 'Aura Wellness Spa',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_183e9dc94-1772144485545.png",
  imageAlt: 'Tranquil spa interior with candles, bamboo accents, calming earthy tones',
  rating: 4.9,
  reviewCount: 267,
  location: 'Kalyani Nagar, Pune',
  distance: '1.7 km',
  startingPrice: 799,
  isOpen: true,
  tags: ['Spa', 'Massage', 'Facial']
},
{
  id: 'e5',
  name: 'Noir Hair Studio',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1a10ac698-1772791433982.png",
  imageAlt: 'Stylish dark-themed hair studio with moody lighting, professional equipment',
  rating: 4.9,
  reviewCount: 521,
  location: 'Jubilee Hills, Hyderabad',
  distance: '3.2 km',
  startingPrice: 800,
  isOpen: true,
  tags: ['Hair Colour', 'Balayage', 'Haircut']
},
{
  id: 'e6',
  name: 'Threads & Tresses',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1f4b93a63-1774475924125.png",
  imageAlt: 'Bright airy salon with natural light, white walls and wooden furniture',
  rating: 4.8,
  reviewCount: 384,
  location: 'Viman Nagar, Pune',
  distance: '2.5 km',
  startingPrice: 1200,
  isOpen: true,
  tags: ['Bridal', 'Makeup', 'Hair Styling']
},
{
  id: 'e7',
  name: 'The Grooming Club',
  image: "https://images.unsplash.com/photo-1606845796255-e92cf63a09e0",
  imageAlt: "Modern men's grooming lounge with leather barber chairs, dark wood paneling",
  rating: 4.9,
  reviewCount: 612,
  location: 'Indiranagar, Bengaluru',
  distance: '1.0 km',
  startingPrice: 399,
  isOpen: true,
  tags: ["Men's Grooming", 'Beard', 'Haircut']
},
{
  id: 'e8',
  name: 'Bliss Nail Studio',
  image: "https://images.unsplash.com/photo-1661256059201-54ac28c7449e",
  imageAlt: 'Minimalist nail studio with soft pastel decor, manicure stations, bright lighting',
  rating: 4.6,
  reviewCount: 203,
  location: 'Andheri West, Mumbai',
  distance: '1.4 km',
  startingPrice: 399,
  isOpen: false,
  tags: ['Nails', 'Manicure', 'Pedicure']
},
{
  id: 'e9',
  name: 'Serene Skin Clinic',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1dedbacc5-1773155489849.png",
  imageAlt: 'Clean clinical skin clinic with white walls, professional facial equipment',
  rating: 4.7,
  reviewCount: 178,
  location: 'Connaught Place, Delhi',
  distance: '0.6 km',
  startingPrice: 650,
  isOpen: true,
  tags: ['Facial', 'Skin Care', 'Cleanup']
},
{
  id: 'e10',
  name: 'Vivid Colour Lounge',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1d637e868-1773064222763.png",
  imageAlt: 'Colourful modern hair salon with artistic decor, colour swatches on walls',
  rating: 4.8,
  reviewCount: 291,
  location: 'Koregaon Park, Pune',
  distance: '2.8 km',
  startingPrice: 999,
  isOpen: true,
  tags: ['Hair Colour', 'Highlights', 'Keratin']
},
{
  id: 'e11',
  name: 'Zen Spa & Wellness',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_12728753c-1772794396660.png",
  imageAlt: 'Peaceful spa with stone decor, soft lighting, bamboo elements and water features',
  rating: 4.9,
  reviewCount: 344,
  location: 'Banjara Hills, Hyderabad',
  distance: '4.1 km',
  startingPrice: 1200,
  isOpen: true,
  tags: ['Spa', 'Body Treatment', 'Massage']
},
{
  id: 'e12',
  name: 'Kiran Beauty Studio',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1e55d4265-1766983051963.png",
  imageAlt: 'Cozy neighbourhood beauty studio with warm lighting and friendly atmosphere',
  rating: 4.5,
  reviewCount: 156,
  location: 'Salt Lake, Kolkata',
  distance: '1.9 km',
  startingPrice: 250,
  isOpen: false,
  tags: ['Haircut', 'Facial', 'Threading']
}];


interface ExploreGridProps {
  activeService: string;
}

export default function ExploreGrid({ activeService }: ExploreGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);

  const filtered = activeService === 'All' ?
  allSalons :
  allSalons.filter((s) =>
  s.tags.some((t) => t.toLowerCase().includes(activeService.toLowerCase()))
  );

  useEffect(() => {
    if (!gridRef.current) return;
    const cards = gridRef.current.querySelectorAll('.reveal-on-scroll');
    cards.forEach((el) => el.classList.remove('is-visible'));
    const timer = setTimeout(() => {
      cards.forEach((el, i) => {
        setTimeout(() => el.classList.add('is-visible'), i * 60);
      });
    }, 50);
    return () => clearTimeout(timer);
  }, [activeService]);

  return (
    <div ref={gridRef}>
      {filtered.length === 0 ?
      <div className="text-center py-20">
          <p className="text-3xl mb-3">✂️</p>
          <p className="text-lg font-600 text-foreground mb-2" style={{ fontWeight: 600 }}>No salons found</p>
          <p className="text-sm text-muted-foreground">Try a different service or location filter.</p>
        </div> :

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 md:gap-6">
          {filtered.map((salon, i) =>
        <div
          key={salon.id}
          className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i % 4 + 1, 4)}`}>
          
              <SalonCard {...salon} />
            </div>
        )}
        </div>
      }
    </div>);

}