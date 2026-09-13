import React from 'react';
import AppImage from '@/components/ui/AppImage';
import { cn } from '@/lib/cn';

interface PhotoHeroProps {
  eyebrow: string;
  title: React.ReactNode;
  description: React.ReactNode;
  image: { src: string; alt: string };
  actions?: React.ReactNode;
  /** Extra content under the actions, e.g. category chips. */
  footer?: React.ReactNode;
  size?: 'tall' | 'medium';
}

/**
 * Full-bleed photo hero with a warm bottom-heavy scrim — the treatment used by the
 * homepage and /for-business. Routes using it belong in `transparentHeaderRoutes`.
 */
export default function PhotoHero({
  eyebrow,
  title,
  description,
  image,
  actions,
  footer,
  size = 'medium',
}: PhotoHeroProps) {
  return (
    <section
      className={cn(
        'relative flex items-end overflow-hidden',
        size === 'tall' ? 'min-h-[90vh]' : 'min-h-[80vh]'
      )}
    >
      <div className="absolute inset-0 z-0">
        <AppImage
          src={image.src}
          alt={image.alt}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 to-transparent" />
      </div>
      <div className="noise-overlay absolute inset-0 z-[1]" />

      <div className="relative z-10 mx-auto w-full max-w-7xl px-5 pb-14 pt-36 md:px-8 md:pb-20">
        <div className="max-w-3xl">
          <div className="mb-6 flex items-center gap-2.5">
            <div className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse-gold" />
            <span className="text-xs font-bold uppercase tracking-widest text-white/70">
              {eyebrow}
            </span>
          </div>
          <h1 className="mb-6 font-display text-hero-xl leading-[1.05] tracking-tight text-white text-balance">
            {title}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-white/75 md:text-xl">{description}</p>
          {actions && <div className="mt-10 flex flex-col gap-4 sm:flex-row">{actions}</div>}
        </div>
        {footer && <div className="mt-10">{footer}</div>}
      </div>
    </section>
  );
}
