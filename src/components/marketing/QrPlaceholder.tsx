import React from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

/**
 * Honest stand-in for the download QR code. Deliberately not QR-like, so nobody tries
 * to scan it before a real store link exists.
 */
export default function QrPlaceholder({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card',
        className
      )}
    >
      <div className="flex h-24 w-24 flex-shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-background">
        <Icon name="QrCodeIcon" size={30} className="text-primary" aria-hidden="true" />
        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
          At launch
        </span>
      </div>
      <div className="max-w-[14rem]">
        <p className="text-sm font-bold text-foreground">Scan to download</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          A QR code will appear here as soon as Sanwaro is live on the App Store and Google Play.
        </p>
      </div>
    </div>
  );
}
