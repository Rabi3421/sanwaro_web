import React from 'react';
import Link from 'next/link';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import RevealSection from '@/components/marketing/RevealSection';
import { cn } from '@/lib/cn';
import type { ServiceCategory } from '@/types/catalog';
import ExampleList from './ExampleList';

interface CategoryFeatureProps {
  category: ServiceCategory;
  index: number;
  /** Put the image on the right on large screens. */
  reverse?: boolean;
}

/** Large editorial row: photo on one side, category story on the other. */
export default function CategoryFeature({
  category,
  index,
  reverse = false,
}: CategoryFeatureProps) {
  return (
    <RevealSection
      as="article"
      id={category.slug}
      stagger={140}
      className="grid scroll-mt-40 grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16"
    >
      <div className={cn('reveal-on-scroll relative lg:col-span-7', reverse && 'lg:order-2')}>
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
          <AppImage
            src={category.image.src}
            alt={category.image.alt}
            fill
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="object-cover grayscale-hover"
          />
        </div>
        <div
          className={cn(
            'glass-warm absolute -bottom-5 flex items-center gap-3 rounded-2xl px-4 py-3 shadow-card-hover',
            reverse ? 'right-4 md:right-8' : 'left-4 md:left-8'
          )}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft">
            <Icon name={category.icon} size={18} className="text-primary" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-sm font-bold text-foreground">{category.name}</span>
            <span className="block text-xs text-muted-foreground">Bookable in the Sanwaro app</span>
          </span>
        </div>
      </div>

      <div className="reveal-on-scroll flex flex-col gap-5 lg:col-span-5">
        <span className="text-xs font-bold uppercase tracking-widest text-primary">
          {String(index).padStart(2, '0')} · {category.group}
        </span>
        <h3 className="font-display text-section-title leading-tight tracking-tight text-foreground">
          {category.name}
        </h3>
        <p className="text-lg leading-relaxed text-muted-foreground">{category.longDescription}</p>
        <ExampleList examples={category.examples} />
        <Link
          href="/download"
          className="group inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary-dark"
        >
          Book {category.name.toLowerCase()} in the app
          <Icon
            name="ArrowRightIcon"
            size={14}
            aria-hidden="true"
            className="transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      </div>
    </RevealSection>
  );
}
