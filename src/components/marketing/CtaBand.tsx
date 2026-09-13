import React from 'react';
import RevealSection from '@/components/marketing/RevealSection';
import { cn } from '@/lib/cn';

interface CtaBandProps {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  tone?: 'background' | 'cream';
  /** Actions (buttons or store badges). */
  children?: React.ReactNode;
}

/** Centered closing call-to-action, matching the homepage's final section. */
export default function CtaBand({
  eyebrow,
  title,
  description,
  tone = 'background',
  children,
}: CtaBandProps) {
  return (
    <RevealSection
      threshold={0.2}
      stagger={120}
      className={cn('py-20 md:py-28', tone === 'cream' ? 'bg-cream' : 'bg-background')}
    >
      <div className="mx-auto max-w-4xl px-5 text-center md:px-8">
        {eyebrow && (
          <div className="reveal-on-scroll">
            <span className="mb-4 block text-xs font-bold uppercase tracking-widest text-primary">
              {eyebrow}
            </span>
          </div>
        )}
        <h2 className="reveal-on-scroll mb-6 font-display text-hero-lg leading-tight tracking-tight text-foreground text-balance">
          {title}
        </h2>
        {description && (
          <p className="reveal-on-scroll mx-auto mb-10 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl">
            {description}
          </p>
        )}
        {children && (
          <div className="reveal-on-scroll flex flex-col items-center justify-center gap-4 sm:flex-row">
            {children}
          </div>
        )}
      </div>
    </RevealSection>
  );
}
