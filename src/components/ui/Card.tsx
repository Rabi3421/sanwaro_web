import React from 'react';
import { cn } from '@/lib/cn';

const paddings = {
  none: '',
  sm: 'p-4',
  md: 'p-5 md:p-6',
  lg: 'p-6 md:p-8',
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: keyof typeof paddings;
  /** Adds the soft card shadow. Dashboard cards are flat by default. */
  raised?: boolean;
}

export default function Card({ padding = 'md', raised = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-card',
        raised && 'shadow-card',
        paddings[padding],
        className
      )}
      {...props}
    />
  );
}

interface CardHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}
