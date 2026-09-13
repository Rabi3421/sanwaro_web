'use client';

import React from 'react';
import Icon from '@/components/ui/AppIcon';

export default function ExploreSearchBar() {
  return (
    <div className="bg-background pt-24 pb-6 border-b border-border">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="mb-5">
          <h1 className="font-display text-2xl md:text-3xl font-700 text-foreground mb-1" style={{ fontWeight: 700 }}>
            Explore salons
          </h1>
          <p className="text-sm text-muted-foreground">500+ salons across 12 cities in India</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-2.5 flex-1 bg-card rounded-xl px-4 py-3.5 border border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all">
            <Icon name="MapPinIcon" size={18} className="text-primary flex-shrink-0" />
            <input
              type="text"
              placeholder="Mumbai, Delhi, Bengaluru..."
              className="flex-1 text-sm text-foreground placeholder:text-muted-foreground bg-transparent focus:outline-none"
              readOnly
            />
          </div>
          <div className="flex items-center gap-2.5 flex-1 bg-card rounded-xl px-4 py-3.5 border border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all">
            <Icon name="MagnifyingGlassIcon" size={18} className="text-muted-foreground flex-shrink-0" />
            <input
              type="text"
              placeholder="Search salons, services..."
              className="flex-1 text-sm text-foreground placeholder:text-muted-foreground bg-transparent focus:outline-none"
              readOnly
            />
          </div>
          <button className="btn-primary px-7 py-3.5 text-sm flex-shrink-0 rounded-xl flex items-center gap-2">
            <Icon name="MagnifyingGlassIcon" size={16} className="text-white" />
            Search
          </button>
        </div>
      </div>
    </div>
  );
}