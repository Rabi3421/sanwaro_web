'use client';

import React, { useState } from 'react';
import Icon from '@/components/ui/AppIcon';

const serviceFilters = ['All', 'Haircut', 'Beard', 'Facial', 'Nails', 'Spa', 'Hair Colour', 'Makeup', "Men\'s Grooming", 'Bridal'];
const ratingFilters = ['Any rating', '4.5+', '4.0+', '3.5+'];
const distanceFilters = ['Any distance', 'Under 1 km', 'Under 3 km', 'Under 5 km'];
const priceFilters = ['Any price', 'Under ₹500', '₹500–₹1000', '₹1000+'];

interface ExploreFiltersProps {
  onServiceChange: (service: string) => void;
  activeService: string;
}

export default function ExploreFilters({ onServiceChange, activeService }: ExploreFiltersProps) {
  const [activeRating, setActiveRating] = useState('Any rating');
  const [activeDistance, setActiveDistance] = useState('Any distance');
  const [activePrice, setActivePrice] = useState('Any price');
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="bg-card border-b border-border sticky top-16 z-30">
      <div className="max-w-7xl mx-auto px-5 md:px-8 py-4">
        {/* Service filter chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {serviceFilters.map((filter) => (
            <button
              key={filter}
              onClick={() => onServiceChange(filter)}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-600 transition-all duration-200 min-h-[44px] ${
                activeService === filter
                  ? 'bg-primary text-primary-foreground shadow-primary'
                  : 'bg-muted text-muted-foreground hover:bg-primary-soft hover:text-primary border border-border'
              }`}
              style={{ fontWeight: 600 }}
            >
              {filter}
            </button>
          ))}

          <div className="w-px h-6 bg-border flex-shrink-0 mx-1" />

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex-shrink-0 flex items-center gap-2 px-4 py-2 rounded-full text-sm font-600 border transition-all duration-200 min-h-[44px] ${
              showFilters ? 'bg-primary-soft border-primary text-primary' : 'bg-card border-border text-muted-foreground hover:border-primary hover:text-primary'
            }`}
            style={{ fontWeight: 600 }}
          >
            <Icon name="AdjustmentsHorizontalIcon" size={16} />
            Filters
          </button>
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Rating */}
            <div>
              <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide mb-2" style={{ fontWeight: 700 }}>Rating</p>
              <div className="flex flex-wrap gap-2">
                {ratingFilters.map((r) => (
                  <button
                    key={r}
                    onClick={() => setActiveRating(r)}
                    className={`px-3 py-1.5 rounded-full text-xs font-600 transition-all ${
                      activeRating === r
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-primary-soft hover:text-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Distance */}
            <div>
              <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide mb-2" style={{ fontWeight: 700 }}>Distance</p>
              <div className="flex flex-wrap gap-2">
                {distanceFilters.map((d) => (
                  <button
                    key={d}
                    onClick={() => setActiveDistance(d)}
                    className={`px-3 py-1.5 rounded-full text-xs font-600 transition-all ${
                      activeDistance === d
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-primary-soft hover:text-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Price */}
            <div>
              <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide mb-2" style={{ fontWeight: 700 }}>Price</p>
              <div className="flex flex-wrap gap-2">
                {priceFilters.map((p) => (
                  <button
                    key={p}
                    onClick={() => setActivePrice(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-600 transition-all ${
                      activePrice === p
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-primary-soft hover:text-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}