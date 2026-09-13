import React from 'react';
import { cn } from '@/lib/cn';

const stores = [
  {
    label: 'App Store',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
      </svg>
    ),
  },
  {
    label: 'Google Play',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3.18 23.76c.28.15.6.19.9.1l12.47-7.19-2.79-2.79-10.58 9.88zM.5 1.4C.19 1.7 0 2.17 0 2.78v18.44c0 .61.19 1.08.5 1.38l.07.07 10.33-10.33v-.24L.57 1.33.5 1.4zM20.37 10.23l-2.93-1.69-3.1 3.1 3.1 3.1 2.96-1.71c.84-.49.84-1.29-.03-1.8zM3.18.24L15.65 7.43l-2.79 2.79L2.28.34c.28-.19.62-.23.9-.1z" />
      </svg>
    ),
  },
];

interface StoreBadgesProps {
  /** `dark` badges for light backgrounds, `light` badges for dark backgrounds. */
  tone?: 'dark' | 'light';
  size?: 'md' | 'lg';
  className?: string;
}

/**
 * App Store / Google Play badges, honestly labelled "Coming soon". Deliberately not
 * links: there are no store listings yet (see appStoreLinks in config/site.ts).
 */
export default function StoreBadges({ tone = 'dark', size = 'md', className }: StoreBadgesProps) {
  return (
    <ul
      aria-label="Sanwaro app availability"
      className={cn('grid grid-cols-1 gap-3 sm:flex sm:flex-wrap', className)}
    >
      {stores.map((store) => (
        <li
          key={store.label}
          aria-label={`${store.label} — coming soon`}
          className={cn(
            'flex cursor-default select-none items-center gap-3 rounded-xl',
            size === 'lg' ? 'px-6 py-3.5' : 'px-5 py-3',
            tone === 'dark' ? 'bg-foreground text-white' : 'bg-white text-foreground'
          )}
        >
          {store.icon}
          <span className="text-left">
            <span
              className={cn(
                'mb-0.5 block text-[10px] uppercase leading-none tracking-wide',
                tone === 'dark' ? 'text-white/60' : 'text-muted-foreground'
              )}
            >
              Coming soon
            </span>
            <span
              className={cn(
                'block font-bold leading-none',
                size === 'lg' ? 'text-base' : 'text-sm'
              )}
            >
              {store.label}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
