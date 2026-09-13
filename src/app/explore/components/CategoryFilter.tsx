'use client';

import React, { useRef } from 'react';
import { serviceCategories } from '../data/salons';

interface CategoryFilterProps {
  activeCategory: string;
  onCategoryChange: (category: string) => void;
}

export default function CategoryFilter({ activeCategory, onCategoryChange }: CategoryFilterProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <div className="bg-white border-b border-border">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div
          ref={scrollRef}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-4"
        >
          {serviceCategories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => onCategoryChange(cat.id)}
                className={`flex-shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-600 transition-all duration-200 min-h-[40px] border ${
                  isActive
                    ? 'bg-primary text-white border-primary shadow-primary/30 shadow-md'
                    : 'bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-primary hover:bg-primary-soft/50'
                }`}
                style={{ fontWeight: 600 }}
              >
                <span className="text-base leading-none">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
