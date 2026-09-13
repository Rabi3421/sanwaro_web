import React from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

export interface SalonCardProps {
  id: string;
  name: string;
  image: string;
  imageAlt: string;
  description: string;
  tags: string[];
  href: string;
  variant?: 'default' | 'compact';
}

/** Showcase card for a kind of studio customers can discover in the app. */
export default function SalonCard({
  name,
  image,
  imageAlt,
  description,
  tags,
  href,
  variant = 'default',
}: SalonCardProps) {
  return (
    <Link
      href={href}
      className="relative group flex flex-col h-full bg-card rounded-2xl border border-border overflow-hidden salon-card-offset shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1"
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

        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5 mt-0.5">
          {tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tag-pill">
              {tag}
            </span>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-auto pt-3 border-t border-border">
          <span className="text-xs text-muted-foreground">Discover in the app</span>
          <span
            className="text-xs font-700 text-primary flex items-center gap-1 group-hover:gap-2 transition-all"
            style={{ fontWeight: 700 }}
          >
            Get the app
            <Icon name="ArrowRightIcon" size={13} className="text-primary" />
          </span>
        </div>
      </div>
    </Link>
  );
}
