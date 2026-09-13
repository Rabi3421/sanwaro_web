'use client';

import React, { useState, useMemo } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ExploreHeader from './components/ExploreHeader';
import CategoryFilter from './components/CategoryFilter';
import FilterBar, { FilterState, defaultFilters } from './components/FilterBar';
import SalonResultCard from './components/SalonResultCard';
import MapView from './components/MapView';
import EmptyState from './components/EmptyState';
import { mockSalons, serviceCategories } from './data/salons';
import Icon from '@/components/ui/AppIcon';

export default function ExplorePage() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Filter salons based on active category and filters
  const filteredSalons = useMemo(() => {
    let result = [...mockSalons];

    // Category filter
    if (activeCategory !== 'all') {
      const catLabel = serviceCategories?.find(c => c?.id === activeCategory)?.label?.toLowerCase() || '';
      result = result?.filter(s =>
        s?.services?.some(svc => svc?.toLowerCase()?.includes(catLabel)) ||
        s?.tags?.some(t => t?.toLowerCase()?.includes(catLabel))
      );
    }

    // Open now filter
    if (filters?.openNow) {
      result = result?.filter(s => s?.isOpen);
    }

    // Rating filter
    if (filters?.rating) {
      const minRating = parseFloat(filters?.rating);
      result = result?.filter(s => s?.rating >= minRating);
    }

    // Price range filter
    if (filters?.priceRange?.length > 0) {
      result = result?.filter(s => filters?.priceRange?.includes(s?.priceRange));
    }

    // Distance filter
    if (filters?.distance) {
      const maxKm = parseFloat(filters?.distance);
      result = result?.filter(s => s?.distanceKm <= maxKm);
    }

    // Sort
    switch (sortBy) {
      case 'rating':
        result?.sort((a, b) => b?.rating - a?.rating);
        break;
      case 'distance':
        result?.sort((a, b) => a?.distanceKm - b?.distanceKm);
        break;
      case 'price-asc':
        result?.sort((a, b) => a?.startingPrice - b?.startingPrice);
        break;
      case 'price-desc':
        result?.sort((a, b) => b?.startingPrice - a?.startingPrice);
        break;
      default:
        // recommended: featured first, then by rating
        result?.sort((a, b) => {
          if (a?.featured && !b?.featured) return -1;
          if (!a?.featured && b?.featured) return 1;
          return b?.rating - a?.rating;
        });
    }

    return result;
  }, [activeCategory, filters, sortBy]);

  const clearFilters = () => {
    setFilters(defaultFilters);
    setActiveCategory('all');
  };

  return (
    <>
      <Header />
      <main className="min-h-screen bg-background">
        {/* Page header + search */}
        <ExploreHeader />

        {/* Category filter pills */}
        <CategoryFilter
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
        />

        {/* Filter bar (desktop) */}
        <div className="hidden md:block">
          <FilterBar
            resultCount={filteredSalons?.length}
            sortBy={sortBy}
            onSortChange={setSortBy}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            filters={filters}
            onFiltersChange={setFilters}
          />
        </div>

        {/* Main content */}
        {viewMode === 'map' ? (
          <MapView salons={filteredSalons} />
        ) : (
          <div className="max-w-7xl mx-auto px-5 md:px-8 py-8 md:py-10">
            {/* Mobile result count */}
            <div className="md:hidden flex items-center justify-between mb-5">
              <div>
                <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>
                  {filteredSalons?.length} salons near Patia
                </p>
                <p className="text-xs text-muted-foreground">Available salons around you</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e?.target?.value)}
                  className="text-xs font-600 text-foreground bg-white border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
                  style={{ fontWeight: 600 }}
                >
                  <option value="recommended">Recommended</option>
                  <option value="rating">Top Rated</option>
                  <option value="distance">Nearest</option>
                  <option value="price-asc">Price ↑</option>
                </select>
              </div>
            </div>

            {/* Results grid or empty state */}
            {filteredSalons?.length === 0 ? (
              <EmptyState onClearFilters={clearFilters} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 md:gap-7">
                {filteredSalons?.map((salon, index) => (
                  <div
                    key={salon?.id}
                    className="animate-fade-up"
                    style={{ animationDelay: `${index * 60}ms`, animationFillMode: 'both' }}
                  >
                    <SalonResultCard
                      salon={salon}
                      featured={salon?.featured}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Load more (visual only) */}
            {filteredSalons?.length > 0 && (
              <div className="flex justify-center mt-12">
                <button className="flex items-center gap-2 px-8 py-3.5 rounded-xl border border-border text-sm font-600 text-muted-foreground hover:text-primary hover:border-primary transition-colors" style={{ fontWeight: 600 }}>
                  <Icon name="ArrowPathIcon" size={16} />
                  Load more salons
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mobile sticky bottom toolbar */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border px-4 py-3 flex items-center gap-2">
          <button
            onClick={() => setMobileFilterOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm font-600 text-foreground hover:bg-muted transition-colors"
            style={{ fontWeight: 600 }}
          >
            <Icon name="AdjustmentsHorizontalIcon" size={16} />
            Filters
          </button>
          <button
            onClick={() => setSortBy(sortBy === 'recommended' ? 'rating' : 'recommended')}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm font-600 text-foreground hover:bg-muted transition-colors"
            style={{ fontWeight: 600 }}
          >
            <Icon name="BarsArrowDownIcon" size={16} />
            Sort
          </button>
          <button
            onClick={() => setViewMode(viewMode === 'grid' ? 'map' : 'grid')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-600 transition-colors ${
              viewMode === 'map' ?'bg-primary text-white border-primary' :'border-border text-foreground hover:bg-muted'
            }`}
            style={{ fontWeight: 600 }}
          >
            <Icon name="MapIcon" size={16} />
            Map
          </button>
        </div>

        {/* Mobile filter drawer */}
        {mobileFilterOpen && (
          <div className="md:hidden">
            <FilterBar
              resultCount={filteredSalons?.length}
              sortBy={sortBy}
              onSortChange={setSortBy}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              filters={filters}
              onFiltersChange={(f) => { setFilters(f); setMobileFilterOpen(false); }}
            />
          </div>
        )}

        {/* Bottom padding for mobile toolbar */}
        <div className="md:hidden h-20" />
      </main>
      <Footer />
    </>
  );
}