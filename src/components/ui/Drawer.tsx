'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@/components/ui/AppIcon';
import { useOverlay } from '@/hooks/useOverlay';
import { cn } from '@/lib/cn';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'md' | 'lg';
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Side panel on tablet/desktop, bottom sheet on phones. */
export default function Drawer({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  children,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useOverlay(open && mounted, onClose, panelRef);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div
        data-overlay-scrim
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 animate-overlay-in bg-[rgba(23,23,23,0.45)]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'absolute flex flex-col bg-card shadow-card-hover focus:outline-none',
          'inset-x-0 bottom-0 max-h-[92vh] animate-sheet-up rounded-t-2xl',
          'md:inset-y-0 md:left-auto md:right-0 md:h-full md:max-h-none md:w-full md:animate-drawer-in md:rounded-none md:rounded-l-2xl',
          size === 'lg' ? 'md:max-w-xl' : 'md:max-w-md'
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 md:px-6 md:py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-foreground">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Icon name="XMarkIcon" size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 md:px-6">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-3 border-t border-border px-5 py-4 md:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
