import React from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

export type AppTab = 'discover' | 'bookings' | 'saved' | 'profile';

const tabs: { id: AppTab; label: string; icon: string }[] = [
  { id: 'discover', label: 'Discover', icon: 'MagnifyingGlassIcon' },
  { id: 'bookings', label: 'Bookings', icon: 'CalendarDaysIcon' },
  { id: 'saved', label: 'Saved', icon: 'HeartIcon' },
  { id: 'profile', label: 'Profile', icon: 'UserIcon' },
];

function StatusBar({ tone }: { tone: 'dark' | 'light' }) {
  return (
    <div
      className={cn(
        'flex h-9 flex-shrink-0 items-center justify-between px-6 text-[10px] font-semibold',
        tone === 'light' ? 'text-white' : 'text-foreground'
      )}
    >
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <svg width="14" height="9" viewBox="0 0 14 9" fill="currentColor" aria-hidden="true">
          <rect x="0" y="6" width="2.5" height="3" rx="0.5" />
          <rect x="3.8" y="4" width="2.5" height="5" rx="0.5" />
          <rect x="7.6" y="2" width="2.5" height="7" rx="0.5" />
          <rect x="11.4" y="0" width="2.5" height="9" rx="0.5" />
        </svg>
        <svg width="20" height="10" viewBox="0 0 20 10" fill="none" aria-hidden="true">
          <rect
            x="0.5"
            y="0.5"
            width="16"
            height="9"
            rx="2.5"
            stroke="currentColor"
            opacity="0.5"
          />
          <rect x="2" y="2" width="11" height="6" rx="1.5" fill="currentColor" />
          <rect
            x="17.8"
            y="3.2"
            width="1.6"
            height="3.6"
            rx="0.8"
            fill="currentColor"
            opacity="0.5"
          />
        </svg>
      </span>
    </div>
  );
}

interface ScreenShellProps {
  /** Shows the bottom tab bar with this tab active. */
  tab?: AppTab;
  /** Lay the status bar over the content (for screens that open with a photo). */
  overlayStatusBar?: boolean;
  statusTone?: 'dark' | 'light';
  children: React.ReactNode;
}

/** Status bar, content area and tab bar shared by the illustrative app screens. */
export default function ScreenShell({
  tab,
  overlayStatusBar = false,
  statusTone = 'dark',
  children,
}: ScreenShellProps) {
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      {overlayStatusBar ? (
        <div className="absolute inset-x-0 top-0 z-20">
          <StatusBar tone={statusTone} />
        </div>
      ) : (
        <StatusBar tone={statusTone} />
      )}
      <div className="relative flex-1 overflow-hidden">{children}</div>
      {tab && (
        <div className="flex flex-shrink-0 items-center justify-around border-t border-border bg-card px-2 pb-4 pt-2">
          {tabs.map((item) => (
            <span
              key={item.id}
              className={cn(
                'flex flex-col items-center gap-0.5 text-[8px] font-semibold',
                item.id === tab ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <Icon
                name={item.icon}
                size={15}
                variant={item.id === tab ? 'solid' : 'outline'}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
