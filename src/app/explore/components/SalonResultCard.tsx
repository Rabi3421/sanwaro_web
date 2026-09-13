'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import { Salon } from '../data/salons';

interface SalonResultCardProps {
  salon: Salon;
  featured?: boolean;
}

const badgeStyles: Record<string, string> = {
  'Popular': 'bg-primary text-white',
  'Top Rated': 'bg-gold/15 text-gold border border-gold/30',
  '20% OFF': 'bg-success-soft text-success border border-success/20',
  'New': 'bg-primary-soft text-primary border border-primary/20',
};

export default function SalonResultCard({ salon, featured }: SalonResultCardProps) {
  const [isFavorited, setIsFavorited] = useState(false);
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);

  return (
    <div className={`group relative bg-white rounded-2xl border overflow-hidden transition-all duration-300 hover:-translate-y-1 ${
      featured
        ? 'border-primary/30 shadow-[0_4px_20px_rgba(181,111,74,0.15)]'
        : 'border-border shadow-card hover:shadow-card-hover'
    }`}>
      {/* Featured label */}
      {featured && (
        <div className="absolute top-0 left-0 right-0 z-10 flex justify-center">
          <div className="bg-primary text-white text-[10px] font-700 px-4 py-1 rounded-b-lg tracking-wider" style={{ fontWeight: 700 }}>
            FEATURED
          </div>
        </div>
      )}

      {/* Image */}
      <div className="relative overflow-hidden h-52 md:h-56">
        <AppImage
          src={salon.image}
          alt={salon.imageAlt}
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

        {/* Badge */}
        {salon.badge && (
          <div className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-700 ${badgeStyles[salon.badge] || 'bg-primary text-white'}`} style={{ fontWeight: 700 }}>
            {salon.badge}
          </div>
        )}

        {/* Open/Closed status */}
        <div className={`absolute ${salon.badge ? 'top-10 left-3' : 'top-3 left-3'} flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-700 backdrop-blur-sm ${
          salon.isOpen
            ? 'bg-success-soft/90 text-success border border-success/20' :'bg-white/80 text-muted-foreground border border-border/50'
        }`} style={{ fontWeight: 700 }}>
          <div className={`w-1.5 h-1.5 rounded-full ${salon.isOpen ? 'bg-success animate-pulse' : 'bg-muted-foreground'}`} />
          {salon.isOpen ? `Open · Until ${salon.closingTime}` : 'Closed'}
        </div>

        {/* Favorite button */}
        <button
          onClick={(e) => { e.preventDefault(); setIsFavorited(!isFavorited); }}
          className={`absolute top-3 right-3 w-9 h-9 rounded-full backdrop-blur-sm flex items-center justify-center transition-all duration-200 border ${
            isFavorited
              ? 'bg-primary border-primary shadow-primary/30 shadow-md'
              : 'bg-white/85 border-border/50 hover:bg-white hover:scale-110'
          }`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill={isFavorited ? 'white' : 'none'}
            stroke={isFavorited ? 'white' : 'currentColor'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={isFavorited ? '' : 'text-muted-foreground'}
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="p-5 flex flex-col gap-3">
        {/* Name + verified */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base font-700 text-foreground leading-tight truncate" style={{ fontWeight: 700 }}>
              {salon.name}
            </h3>
            {salon.verified && (
              <div className="flex-shrink-0 w-4 h-4 rounded-full bg-primary flex items-center justify-center" title="Verified">
                <Icon name="CheckIcon" size={10} className="text-white" />
              </div>
            )}
          </div>
          <span className="flex-shrink-0 text-xs font-600 text-muted-foreground bg-muted px-2 py-0.5 rounded-full" style={{ fontWeight: 600 }}>
            {salon.businessType}
          </span>
        </div>

        {/* Rating */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map(s => (
              <svg key={s} width="12" height="12" viewBox="0 0 24 24"
                fill={s <= Math.round(salon.rating) ? '#D8A328' : 'none'}
                stroke={s <= Math.round(salon.rating) ? '#D8A328' : '#EAE5DF'}
                strokeWidth="1.5"
              >
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
            ))}
          </div>
          <span className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>{salon.rating}</span>
          <span className="text-xs text-muted-foreground">({salon.reviewCount} reviews)</span>
        </div>

        {/* Location + distance */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Icon name="MapPinIcon" size={13} className="text-muted-foreground flex-shrink-0" />
            <span>{salon.location}</span>
          </div>
          <span className="text-border">·</span>
          <div className="flex items-center gap-1">
            <Icon name="ArrowsPointingOutIcon" size={12} className="text-muted-foreground flex-shrink-0" />
            <span className="font-600 text-foreground" style={{ fontWeight: 600 }}>{salon.distance}</span>
          </div>
        </div>

        {/* Service tags */}
        <div className="flex flex-wrap gap-1.5">
          {salon.tags.slice(0, 3).map(tag => (
            <span key={tag} className="px-2.5 py-1 bg-muted rounded-full text-xs font-500 text-muted-foreground" style={{ fontWeight: 500 }}>
              {tag}
            </span>
          ))}
        </div>

        {/* Divider */}
        <div className="border-t border-border" />

        {/* Price + availability */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-600 mb-0.5" style={{ fontWeight: 600 }}>Services from</p>
            <p className="text-base font-700 text-foreground" style={{ fontWeight: 700 }}>₹{salon.startingPrice}</p>
          </div>

          {/* Next available slots */}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-600 mb-1.5" style={{ fontWeight: 600 }}>Next available</p>
            <div className="flex flex-wrap gap-1.5">
              {salon.availabilitySlots.slice(0, 3).map(slot => (
                <button
                  key={slot.time}
                  onMouseEnter={() => setHoveredSlot(slot.time)}
                  onMouseLeave={() => setHoveredSlot(null)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-600 border transition-all duration-150 ${
                    hoveredSlot === slot.time
                      ? 'bg-primary text-white border-primary' :'bg-primary-soft text-primary border-primary/20 hover:bg-primary hover:text-white hover:border-primary'
                  }`}
                  style={{ fontWeight: 600 }}
                >
                  {slot.time}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* View salon CTA */}
        <Link
          href={`/explore/${salon.id}`}
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-border text-sm font-600 text-foreground hover:bg-primary hover:text-white hover:border-primary transition-all duration-200 group/btn mt-1"
          style={{ fontWeight: 600 }}
        >
          View salon
          <Icon name="ArrowRightIcon" size={14} className="transition-transform group-hover/btn:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
