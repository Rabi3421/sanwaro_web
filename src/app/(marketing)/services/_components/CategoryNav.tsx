import React from 'react';
import Icon from '@/components/ui/AppIcon';
import { serviceCategories } from '@/data/serviceCategories';

/** Sticky, horizontally scrollable jump bar for the ten categories. */
export default function CategoryNav() {
  return (
    <nav
      aria-label="Service categories"
      className="sticky top-16 z-30 border-b border-border bg-white/90 backdrop-blur-md"
    >
      {/* Scrolls on smaller screens; on xl the icons drop so all ten chips fit centred. */}
      <div className="no-scrollbar mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 py-3 md:px-8 xl:justify-center">
        {serviceCategories.map((category) => (
          <a
            key={category.slug}
            href={`#${category.slug}`}
            className="flex flex-shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
          >
            <Icon
              name={category.icon}
              size={16}
              className="text-primary xl:hidden"
              aria-hidden="true"
            />
            {category.name}
          </a>
        ))}
      </div>
    </nav>
  );
}
