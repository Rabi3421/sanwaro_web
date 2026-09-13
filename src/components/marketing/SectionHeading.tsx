import React from 'react';
import { cn } from '@/lib/cn';

interface SectionHeadingProps {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: 'left' | 'center';
  /** `dark` for headings on the charcoal sections. */
  tone?: 'light' | 'dark';
  as?: 'h1' | 'h2' | 'h3';
  /** Adds `.reveal-on-scroll` so a parent RevealSection animates it. */
  reveal?: boolean;
  className?: string;
}

/** Eyebrow + Fraunces title + supporting line — the homepage section heading pattern. */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'light',
  as: Heading = 'h2',
  reveal = true,
  className,
}: SectionHeadingProps) {
  const centered = align === 'center';
  return (
    <div className={cn(centered && 'text-center', reveal && 'reveal-on-scroll', className)}>
      {eyebrow && (
        <span className="mb-3 block text-xs font-bold uppercase tracking-widest text-primary">
          {eyebrow}
        </span>
      )}
      <Heading
        className={cn(
          'font-display text-section-title tracking-tight text-balance',
          tone === 'dark' ? 'text-white' : 'text-foreground'
        )}
      >
        {title}
      </Heading>
      {description && (
        <p
          className={cn(
            'mt-3 max-w-xl text-lg leading-relaxed',
            centered && 'mx-auto',
            tone === 'dark' ? 'text-white/65' : 'text-muted-foreground'
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}
