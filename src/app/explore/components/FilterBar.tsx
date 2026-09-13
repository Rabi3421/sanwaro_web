'use client';

import React, { useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import FilterDrawer from './FilterDrawer';

interface FilterBarProps {
  resultCount: number;
  sortBy: string;
  onSortChange: (sort: string) => void;
  viewMode: 'grid' | 'map';
  onViewModeChange: (mode: 'grid' | 'map') => void;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
}

export interface FilterState {
  availableToday: boolean;
  openNow: boolean;
  rating: string;
  priceRange: string[];
  distance: string;
  businessType: string[];
  genderServed: string;
}

export const defaultFilters: FilterState = {
  availableToday: false,
  openNow: false,
  rating: '',
  priceRange: [],
  distance: '',
  businessType: [],
  genderServed: '',
};

const sortOptions = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Rating: High to Low' },
  { value: 'distance', label: 'Distance: Nearest' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
];

export default function FilterBar({
  resultCount,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  filters,
  onFiltersChange,
}: FilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeFilterCount = [
    filters.availableToday,
    filters.openNow,
    !!filters.rating,
    filters.priceRange.length > 0,
    !!filters.distance,
    filters.businessType.length > 0,
    !!filters.genderServed,
  ].filter(Boolean).length;

  const toggleFilter = (key: keyof FilterState, value?: string) => {
    if (key === 'availableToday' || key === 'openNow') {
      onFiltersChange({ ...filters, [key]: !filters[key] });
    } else if (key === 'rating') {
      onFiltersChange({ ...filters, rating: filters.rating === value ? '' : (value || '') });
    }
  };

  return (
    <>
      <div className="bg-background border-b border-border sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4">
            {/* Left: Result count */}
            <div className="hidden md:block flex-shrink-0">
              <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                {resultCount} salons near Patia
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Available salons and beauty professionals around you
              </p>
            </div>

            {/* Filter pills + sort + view */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1 md:flex-none md:justify-end">
              {/* Quick filter pills */}
              <button
                onClick={() => toggleFilter('availableToday')}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-600 border transition-all duration-200 ${
                  filters.availableToday
                    ? 'bg-primary text-white border-primary' :'bg-white text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                }`}
                style={{ fontWeight: 600 }}
              >
                <Icon name="CalendarDaysIcon" size={13} />
                Available today
              </button>

              <button
                onClick={() => toggleFilter('openNow')}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-600 border transition-all duration-200 ${
                  filters.openNow
                    ? 'bg-primary text-white border-primary' :'bg-white text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                }`}
                style={{ fontWeight: 600 }}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${filters.openNow ? 'bg-white' : 'bg-success'}`} />
                Open now
              </button>

              <button
                onClick={() => toggleFilter('rating', '4.5')}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-600 border transition-all duration-200 ${
                  filters.rating === '4.5' ?'bg-primary text-white border-primary' :'bg-white text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                }`}
                style={{ fontWeight: 600 }}
              >
                ★ 4.5+
              </button>

              {/* Divider */}
              <div className="w-px h-5 bg-border flex-shrink-0" />

              {/* More filters */}
              <button
                onClick={() => setDrawerOpen(true)}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-600 border transition-all duration-200 ${
                  activeFilterCount > 0
                    ? 'bg-primary-soft border-primary text-primary' :'bg-white text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                }`}
                style={{ fontWeight: 600 }}
              >
                <Icon name="AdjustmentsHorizontalIcon" size={13} />
                More filters
                {activeFilterCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-primary text-white text-[10px] flex items-center justify-center font-700" style={{ fontWeight: 700 }}>
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Divider */}
              <div className="w-px h-5 bg-border flex-shrink-0" />

              {/* Sort */}
              <div className="flex-shrink-0 flex items-center gap-1.5">
                <Icon name="BarsArrowDownIcon" size={14} className="text-muted-foreground" />
                <select
                  value={sortBy}
                  onChange={e => onSortChange(e.target.value)}
                  className="text-xs font-600 text-foreground bg-transparent border-none focus:outline-none cursor-pointer"
                  style={{ fontWeight: 600 }}
                >
                  {sortOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* View toggle */}
              <div className="flex-shrink-0 flex items-center bg-muted rounded-lg p-0.5 border border-border">
                <button
                  onClick={() => onViewModeChange('grid')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-600 transition-all ${
                    viewMode === 'grid' ?'bg-white text-foreground shadow-sm' :'text-muted-foreground hover:text-foreground'
                  }`}
                  style={{ fontWeight: 600 }}
                  title="Grid view"
                >
                  <Icon name="Squares2X2Icon" size={14} />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  onClick={() => onViewModeChange('map')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-600 transition-all ${
                    viewMode === 'map' ?'bg-white text-foreground shadow-sm' :'text-muted-foreground hover:text-foreground'
                  }`}
                  style={{ fontWeight: 600 }}
                  title="Map view"
                >
                  <Icon name="MapIcon" size={14} />
                  <span className="hidden sm:inline">Map</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={filters}
        onFiltersChange={onFiltersChange}
        resultCount={resultCount}
      />
    </>
  );
}
