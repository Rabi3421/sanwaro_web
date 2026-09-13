'use client';

import React, { useState, useRef, useEffect } from 'react';
import Icon from '@/components/ui/AppIcon';
import { searchSuggestions, recentSearches } from '../data/salons';

interface ExploreHeaderProps {
  onSearch?: (query: string, location: string) => void;
}

export default function ExploreHeader({ onSearch }: ExploreHeaderProps) {
  const [location, setLocation] = useState('Patia, Bhubaneswar');
  const [searchQuery, setSearchQuery] = useState('');
  const [availability, setAvailability] = useState('Any time');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [focusedField, setFocusedField] = useState<'location' | 'search' | 'date' | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const filteredSuggestions = searchQuery.length > 0
    ? searchSuggestions.filter(s => s.toLowerCase().includes(searchQuery.toLowerCase()))
    : searchSuggestions;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
        setFocusedField(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSuggestionClick = (suggestion: string) => {
    setSearchQuery(suggestion);
    setShowSuggestions(false);
    setFocusedField(null);
  };

  const handleSearch = () => {
    onSearch?.(searchQuery, location);
    setShowSuggestions(false);
  };

  const availabilityOptions = ['Any time', 'Today', 'Tomorrow', 'This weekend', 'Next week'];

  return (
    <section className="bg-cream pt-24 pb-10 md:pt-28 md:pb-12 border-b border-border">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        {/* Page header text */}
        <div className="mb-8 md:mb-10">
          <p className="text-xs font-700 tracking-[0.18em] text-primary uppercase mb-3" style={{ fontWeight: 700 }}>
            DISCOVER SANWARO
          </p>
          <h1 className="font-display text-hero-lg font-700 text-foreground mb-3 leading-tight" style={{ fontWeight: 700 }}>
            Find your perfect salon.
          </h1>
          <p className="text-base text-muted-foreground max-w-lg leading-relaxed">
            Explore trusted salons, beauty studios and grooming professionals near you.
          </p>
        </div>

        {/* Search bar */}
        <div ref={searchRef} className="relative">
          <div className={`flex flex-col md:flex-row bg-white rounded-2xl border transition-all duration-300 overflow-visible ${
            focusedField ? 'border-primary shadow-[0_0_0_3px_rgba(181,111,74,0.12)]' : 'border-border shadow-card'
          }`}>
            {/* Location field */}
            <div
              className={`flex items-center gap-3 px-5 py-4 md:py-0 md:flex-1 md:border-r border-b md:border-b-0 border-border cursor-pointer transition-colors ${
                focusedField === 'location' ? 'bg-primary-soft/30' : 'hover:bg-muted/40'
              } md:rounded-l-2xl`}
              onClick={() => setFocusedField('location')}
            >
              <Icon name="MapPinIcon" size={18} className="text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-700 text-muted-foreground uppercase tracking-wider mb-0.5" style={{ fontWeight: 700 }}>Location</p>
                <input
                  type="text"
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  onFocus={() => setFocusedField('location')}
                  className="w-full text-sm font-600 text-foreground bg-transparent focus:outline-none placeholder:text-muted-foreground"
                  style={{ fontWeight: 600 }}
                  placeholder="Patia, Bhubaneswar"
                />
              </div>
            </div>

            {/* Search field */}
            <div
              className={`flex items-center gap-3 px-5 py-4 md:py-0 md:flex-[1.5] md:border-r border-b md:border-b-0 border-border cursor-pointer transition-colors ${
                focusedField === 'search' ? 'bg-primary-soft/30' : 'hover:bg-muted/40'
              }`}
              onClick={() => { setFocusedField('search'); setShowSuggestions(true); }}
            >
              <Icon name="MagnifyingGlassIcon" size={18} className="text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-700 text-muted-foreground uppercase tracking-wider mb-0.5" style={{ fontWeight: 700 }}>Search</p>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                  onFocus={() => { setFocusedField('search'); setShowSuggestions(true); }}
                  className="w-full text-sm font-600 text-foreground bg-transparent focus:outline-none placeholder:text-muted-foreground"
                  style={{ fontWeight: 600 }}
                  placeholder="Haircut, facial, nail extensions..."
                  onKeyDown={e => e.key === 'Enter' && handleSearch()}
                />
              </div>
              {searchQuery && (
                <button
                  onClick={e => { e.stopPropagation(); setSearchQuery(''); }}
                  className="text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                >
                  <Icon name="XMarkIcon" size={15} />
                </button>
              )}
            </div>

            {/* Availability field */}
            <div
              className={`flex items-center gap-3 px-5 py-4 md:py-0 md:flex-1 cursor-pointer transition-colors ${
                focusedField === 'date' ? 'bg-primary-soft/30' : 'hover:bg-muted/40'
              }`}
              onClick={() => setFocusedField('date')}
            >
              <Icon name="CalendarDaysIcon" size={18} className="text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-700 text-muted-foreground uppercase tracking-wider mb-0.5" style={{ fontWeight: 700 }}>Availability</p>
                <select
                  value={availability}
                  onChange={e => setAvailability(e.target.value)}
                  onFocus={() => setFocusedField('date')}
                  className="w-full text-sm font-600 text-foreground bg-transparent focus:outline-none cursor-pointer appearance-none"
                  style={{ fontWeight: 600 }}
                >
                  {availabilityOptions.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Search button */}
            <div className="p-2.5 flex-shrink-0">
              <button
                onClick={handleSearch}
                className="btn-primary w-full md:w-auto px-7 py-3.5 rounded-xl text-sm font-700 flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ fontWeight: 700 }}
              >
                <Icon name="MagnifyingGlassIcon" size={16} className="text-white" />
                <span>Search</span>
              </button>
            </div>
          </div>

          {/* Suggestions dropdown */}
          {showSuggestions && focusedField === 'search' && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-border shadow-card-hover z-50 overflow-hidden">
              {recentSearches.length > 0 && !searchQuery && (
                <div className="px-5 pt-4 pb-2">
                  <p className="text-[10px] font-700 text-muted-foreground uppercase tracking-wider mb-2.5" style={{ fontWeight: 700 }}>Recent searches</p>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map(s => (
                      <button
                        key={s}
                        onClick={() => handleSuggestionClick(s)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-full text-xs font-600 text-muted-foreground hover:bg-primary-soft hover:text-primary transition-colors"
                        style={{ fontWeight: 600 }}
                      >
                        <Icon name="ClockIcon" size={12} />
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="px-5 pt-3 pb-4">
                <p className="text-[10px] font-700 text-muted-foreground uppercase tracking-wider mb-2.5" style={{ fontWeight: 700 }}>
                  {searchQuery ? 'Suggestions' : 'Popular searches'}
                </p>
                <div className="flex flex-col">
                  {filteredSuggestions.slice(0, 7).map(s => (
                    <button
                      key={s}
                      onClick={() => handleSuggestionClick(s)}
                      className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-muted transition-colors text-left group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-primary-soft flex items-center justify-center flex-shrink-0">
                        <Icon name="MagnifyingGlassIcon" size={13} className="text-primary" />
                      </div>
                      <span className="text-sm font-500 text-foreground group-hover:text-primary transition-colors" style={{ fontWeight: 500 }}>
                        {s}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
