'use client';

import React from 'react';
import Icon from '@/components/ui/AppIcon';

interface EmptyStateProps {
  onClearFilters: () => void;
}

export default function EmptyState({ onClearFilters }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      {/* Illustration */}
      <div className="relative mb-8">
        <div className="w-24 h-24 rounded-full bg-primary-soft flex items-center justify-center">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
            <path d="M8 11h6M11 8v6" />
          </svg>
        </div>
        {/* Decorative dots */}
        <div className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-gold/30" />
        <div className="absolute -bottom-1 -left-3 w-3 h-3 rounded-full bg-primary/20" />
      </div>

      <h3 className="font-display text-2xl font-700 text-foreground mb-3" style={{ fontWeight: 700 }}>
        No salons match those filters.
      </h3>
      <p className="text-muted-foreground text-base max-w-sm leading-relaxed mb-8">
        Try expanding your distance or changing your availability. There are great salons nearby.
      </p>

      <div className="flex flex-col sm:flex-row items-center gap-3">
        <button
          onClick={onClearFilters}
          className="btn-primary px-7 py-3 text-sm font-600 rounded-xl"
          style={{ fontWeight: 600 }}
        >
          Clear filters
        </button>
        <button
          onClick={onClearFilters}
          className="flex items-center gap-2 px-7 py-3 rounded-xl border border-border text-sm font-600 text-muted-foreground hover:text-primary hover:border-primary transition-colors"
          style={{ fontWeight: 600 }}
        >
          <Icon name="MapPinIcon" size={15} />
          Explore nearby salons
        </button>
      </div>

      {/* Suggestion chips */}
      <div className="mt-10">
        <p className="text-xs text-muted-foreground mb-3 font-600 uppercase tracking-wider" style={{ fontWeight: 600 }}>Try searching for</p>
        <div className="flex flex-wrap justify-center gap-2">
          {['Haircut', 'Facial', 'Spa', 'Beard Trim', 'Nail Extensions'].map(s => (
            <span key={s} className="px-3 py-1.5 bg-muted rounded-full text-xs font-600 text-muted-foreground" style={{ fontWeight: 600 }}>
              {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
