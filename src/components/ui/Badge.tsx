import React from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'noshow'
  | 'gold'
  | 'outline';

const toneClasses: Record<BadgeTone, { badge: string; dot: string }> = {
  neutral: { badge: 'bg-muted text-neutral-foreground', dot: 'bg-neutral-foreground' },
  primary: { badge: 'bg-primary-soft text-primary-dark', dot: 'bg-primary' },
  success: { badge: 'bg-success-soft text-success-foreground', dot: 'bg-success' },
  warning: { badge: 'bg-warning-soft text-warning-foreground', dot: 'bg-warning' },
  danger: { badge: 'bg-danger-soft text-danger-foreground', dot: 'bg-danger' },
  noshow: { badge: 'bg-noshow-soft text-noshow-foreground', dot: 'bg-noshow' },
  gold: { badge: 'bg-cream text-warning-foreground', dot: 'bg-gold' },
  outline: {
    badge: 'border border-border bg-card text-muted-foreground',
    dot: 'bg-muted-foreground',
  },
};

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  /** Heroicons outline name. */
  icon?: string;
  size?: 'sm' | 'md';
  className?: string;
  children: React.ReactNode;
}

export default function Badge({
  tone = 'neutral',
  dot = false,
  icon,
  size = 'md',
  className,
  children,
}: BadgeProps) {
  const classes = toneClasses[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        classes.badge,
        className
      )}
    >
      {dot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', classes.dot)} />}
      {icon && <Icon name={icon} size={size === 'sm' ? 12 : 14} aria-hidden="true" />}
      {children}
    </span>
  );
}
