import React from 'react';
import { cn } from '@/lib/cn';

const widths = {
  sm: 'w-52',
  md: 'w-64',
  lg: 'w-64 md:w-72',
};

interface PhoneFrameProps {
  /** Describes the illustrated screen for assistive technology. */
  label: string;
  size?: keyof typeof widths;
  /** Include a position class (`relative` / `absolute`); the frame sets none itself. */
  className?: string;
  children: React.ReactNode;
}

/** Charcoal phone frame from the homepage app section, holding a mock app screen. */
export default function PhoneFrame({ label, size = 'md', className, children }: PhoneFrameProps) {
  return (
    <div role="img" aria-label={label} className={cn(widths[size], className)}>
      <div className="rounded-[2.5rem] bg-foreground p-3 shadow-[0_32px_80px_rgba(23,23,23,0.25)]">
        <div className="relative aspect-[9/19] overflow-hidden rounded-[2rem] bg-background">
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-2 z-30 h-5 w-20 -translate-x-1/2 rounded-full bg-foreground"
          />
          {children}
        </div>
      </div>
    </div>
  );
}
