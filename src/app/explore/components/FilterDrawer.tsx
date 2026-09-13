'use client';

import React, { useEffect } from 'react';
import Icon from '@/components/ui/AppIcon';
import { FilterState, defaultFilters } from './FilterBar';

interface FilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  resultCount: number;
}

const serviceOptions = ['Hair', 'Beard', 'Beauty', 'Nails', 'Spa', 'Makeup', 'Bridal'];
const priceOptions = [
  { value: '₹', label: '₹', desc: 'Budget friendly' },
  { value: '₹₹', label: '₹₹', desc: 'Mid range' },
  { value: '₹₹₹', label: '₹₹₹', desc: 'Premium' },
];
const distanceOptions = [
  { value: '1', label: 'Within 1 km' },
  { value: '3', label: 'Within 3 km' },
  { value: '5', label: 'Within 5 km' },
  { value: '10', label: 'Within 10 km' },
];
const ratingOptions = [
  { value: '4.5', label: '4.5+', stars: 5 },
  { value: '4.0', label: '4.0+', stars: 4 },
  { value: '3.5', label: '3.5+', stars: 4 },
];
const availabilityOptions = [
  { value: 'now', label: 'Available now' },
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'weekend', label: 'This weekend' },
];
const businessTypeOptions = [
  "Men\'s Salon",
  "Women\'s Salon",
  'Unisex Salon',
  'Beauty Parlour',
  'Spa',
  'Studio',
];

export default function FilterDrawer({ isOpen, onClose, filters, onFiltersChange, resultCount }: FilterDrawerProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  const toggleArrayFilter = (key: 'priceRange' | 'businessType', value: string) => {
    const arr = filters[key] as string[];
    const updated = arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value];
    onFiltersChange({ ...filters, [key]: updated });
  };

  const clearAll = () => onFiltersChange(defaultFilters);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-foreground/30 backdrop-blur-sm z-50 animate-fade-in"
        onClick={onClose}
      />

      {/* Drawer — desktop: right side panel, mobile: bottom sheet */}
      <div className="fixed bottom-0 left-0 right-0 md:bottom-auto md:top-0 md:right-0 md:left-auto md:h-full md:w-[420px] bg-white z-50 flex flex-col rounded-t-3xl md:rounded-none md:rounded-l-3xl shadow-[0_-8px_40px_rgba(23,23,23,0.15)] md:shadow-[-8px_0_40px_rgba(23,23,23,0.12)]"
          style={{ maxHeight: '90vh', overflowY: 'auto' }}
        >
          {/* Handle (mobile) */}
          <div className="md:hidden flex justify-center pt-3 pb-1 flex-shrink-0">
            <div className="w-10 h-1 rounded-full bg-border" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-border flex-shrink-0">
            <div>
              <h2 className="text-base font-700 text-foreground" style={{ fontWeight: 700 }}>Filters</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Refine your search</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={clearAll}
                className="text-xs font-600 text-primary hover:text-primary-dark transition-colors underline underline-offset-2"
                style={{ fontWeight: 600 }}
              >
                Clear all
              </button>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-muted flex items-center justify-center hover:bg-border transition-colors"
              >
                <Icon name="XMarkIcon" size={16} className="text-foreground" />
              </button>
            </div>
          </div>

          {/* Filter content */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
            {/* Service */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Service</p>
              <div className="flex flex-wrap gap-2">
                {serviceOptions.map(s => (
                  <button
                    key={s}
                    onClick={() => toggleArrayFilter('businessType', s)}
                    className={`px-4 py-2 rounded-full text-sm font-600 border transition-all ${
                      filters.businessType.includes(s)
                        ? 'bg-primary text-white border-primary' :'bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Price range */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Price Range</p>
              <div className="flex gap-3">
                {priceOptions.map(p => (
                  <button
                    key={p.value}
                    onClick={() => toggleArrayFilter('priceRange', p.value)}
                    className={`flex-1 flex flex-col items-center py-3 rounded-xl border-2 transition-all ${
                      filters.priceRange.includes(p.value)
                        ? 'border-primary bg-primary-soft text-primary' :'border-border bg-background text-muted-foreground hover:border-primary/40'
                    }`}
                  >
                    <span className="text-base font-700" style={{ fontWeight: 700 }}>{p.label}</span>
                    <span className="text-[10px] mt-0.5 font-500" style={{ fontWeight: 500 }}>{p.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Distance */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Distance</p>
              <div className="flex flex-col gap-2">
                {distanceOptions.map(d => (
                  <button
                    key={d.value}
                    onClick={() => onFiltersChange({ ...filters, distance: filters.distance === d.value ? '' : d.value })}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all text-sm font-600 ${
                      filters.distance === d.value
                        ? 'border-primary bg-primary-soft text-primary' :'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    <span>{d.label}</span>
                    {filters.distance === d.value && (
                      <Icon name="CheckIcon" size={15} className="text-primary" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Rating */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Minimum Rating</p>
              <div className="flex gap-2">
                {ratingOptions.map(r => (
                  <button
                    key={r.value}
                    onClick={() => onFiltersChange({ ...filters, rating: filters.rating === r.value ? '' : r.value })}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border transition-all text-sm font-600 ${
                      filters.rating === r.value
                        ? 'border-primary bg-primary-soft text-primary' :'border-border bg-background text-muted-foreground hover:border-primary/40'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    <span className="text-gold">★</span>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Availability */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Availability</p>
              <div className="grid grid-cols-2 gap-2">
                {availabilityOptions.map(a => (
                  <button
                    key={a.value}
                    onClick={() => onFiltersChange({ ...filters, genderServed: filters.genderServed === a.value ? '' : a.value })}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all text-sm font-600 ${
                      filters.genderServed === a.value
                        ? 'border-primary bg-primary-soft text-primary' :'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    <Icon name="ClockIcon" size={14} />
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Business type */}
            <div>
              <p className="text-xs font-700 text-foreground uppercase tracking-wider mb-3" style={{ fontWeight: 700 }}>Business Type</p>
              <div className="flex flex-wrap gap-2">
                {businessTypeOptions.map(b => (
                  <button
                    key={b}
                    onClick={() => toggleArrayFilter('businessType', b)}
                    className={`px-4 py-2 rounded-full text-sm font-600 border transition-all ${
                      filters.businessType.includes(b)
                        ? 'bg-primary text-white border-primary' :'bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Footer CTA */}
          <div className="px-6 py-5 border-t border-border flex-shrink-0">
            <button
              onClick={onClose}
              className="btn-primary w-full py-4 text-sm font-700 rounded-xl"
              style={{ fontWeight: 700 }}
            >
              Show {resultCount} salons
            </button>
          </div>
        </div>
    </>
  );
}
