import React from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import RevealSection from '@/components/marketing/RevealSection';
import { cn } from '@/lib/cn';
import type { ServiceCategory } from '@/types/catalog';
import ExampleList from './ExampleList';

interface CategoryCardProps {
  category: ServiceCategory;
  index: number;
  className?: string;
}

/** Photo card for a category, used in the two- and three-up rows. */
export default function CategoryCard({ category, index, className }: CategoryCardProps) {
  return (
    <RevealSection as="article" id={category.slug} className={cn('scroll-mt-40', className)}>
      {/* Reveal lives on the wrapper so the card's hover lift isn't overridden. */}
      <div className="reveal-on-scroll h-full">
        <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
          <div className="relative h-60 overflow-hidden md:h-64">
            <AppImage
              src={category.image.src}
              alt={category.image.alt}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover grayscale-hover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
            <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-foreground backdrop-blur-sm">
              {String(index).padStart(2, '0')} · {category.group}
            </span>
          </div>

          <div className="flex flex-1 flex-col gap-4 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary-soft">
                <Icon name={category.icon} size={20} className="text-primary" aria-hidden="true" />
              </span>
              <h3 className="font-display text-2xl leading-tight tracking-tight text-foreground">
                {category.name}
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {category.longDescription}
            </p>
            <ExampleList examples={category.examples} size="sm" />
            <div className="mt-auto flex items-center justify-between border-t border-border pt-4">
              <span className="text-xs text-muted-foreground">Bookable in the app</span>
              <Link
                href="/download"
                className="flex items-center gap-1 text-xs font-bold text-primary transition-all group-hover:gap-2"
              >
                Get the app
                <Icon name="ArrowRightIcon" size={13} className="text-primary" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </RevealSection>
  );
}
