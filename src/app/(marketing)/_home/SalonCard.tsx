import React from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

export interface SalonCardProps {
  id: string;
  name: string;
  image: string;
  imageAlt: string;
  rating: number;
  reviewCount: number;
  location: string;
  distance: string;
  startingPrice: number;
  isOpen: boolean;
  tags: string[];
  variant?: 'default' | 'compact';
}

export default function SalonCard({
  name,
  image,
  imageAlt,
  rating,
  reviewCount,
  location,
  distance,
  startingPrice,
  isOpen,
  tags,
  variant = 'default',
}: SalonCardProps) {
  return (
    <Link
      href="/explore"
      className="relative group flex flex-col bg-card rounded-2xl border border-border overflow-hidden salon-card-offset shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1"
    >
      {/* Image */}
      <div
        className={`relative overflow-hidden flex-shrink-0 ${variant === 'compact' ? 'h-44' : 'h-52 md:h-56'}`}
      >
        <AppImage
          src={image}
          alt={imageAlt}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover grayscale-hover"
        />
        {/* Open/Closed badge */}
        <div
          className={`absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-700 ${
            isOpen
              ? 'bg-success-soft text-success border border-success/20'
              : 'bg-muted text-muted-foreground border border-border'
          }`}
          style={{ fontWeight: 700 }}
        >
          <div
            className={`w-1.5 h-1.5 rounded-full ${isOpen ? 'bg-success animate-pulse' : 'bg-muted-foreground'}`}
          />
          {isOpen ? 'Open now' : 'Closed'}
        </div>
        {/* Favorite */}
        <button className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/85 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors border border-border/50">
          <Icon
            name="HeartIcon"
            size={16}
            className="text-muted-foreground hover:text-primary transition-colors"
          />
        </button>
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col gap-2.5 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3
            className="text-card-title font-700 text-foreground leading-tight"
            style={{ fontWeight: 700 }}
          >
            {name}
          </h3>
        </div>

        {/* Rating */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <svg
                key={s}
                width="11"
                height="11"
                viewBox="0 0 24 24"
                className={s <= Math.round(rating) ? 'star-filled' : 'star-empty'}
              >
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
            ))}
          </div>
          <span className="text-xs font-700 text-foreground" style={{ fontWeight: 700 }}>
            {rating}
          </span>
          <span className="text-xs text-muted-foreground">({reviewCount} reviews)</span>
        </div>

        {/* Location + Distance */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Icon name="MapPinIcon" size={13} className="text-muted-foreground flex-shrink-0" />
          <span>{location}</span>
          <span className="text-border">·</span>
          <span>{distance}</span>
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5 mt-0.5">
          {tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tag-pill">
              {tag}
            </span>
          ))}
        </div>

        {/* Price + CTA */}
        <div className="flex items-center justify-between mt-auto pt-3 border-t border-border">
          <div>
            <span className="text-xs text-muted-foreground">Starting from</span>
            <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
              ₹{startingPrice}
            </p>
          </div>
          <span
            className="text-xs font-700 text-primary flex items-center gap-1 group-hover:gap-2 transition-all"
            style={{ fontWeight: 700 }}
          >
            Book now
            <Icon name="ArrowRightIcon" size={13} className="text-primary" />
          </span>
        </div>
      </div>
    </Link>
  );
}
