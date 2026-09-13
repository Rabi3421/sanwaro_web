import React from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

interface FeatureCardProps {
  /** Heroicons outline name. */
  icon: string;
  title: string;
  description: string;
  className?: string;
}

/** Icon card matching the homepage "How Sanwaro works" cards. */
export default function FeatureCard({ icon, title, description, className }: FeatureCardProps) {
  return (
    <div
      className={cn(
        'group h-full rounded-2xl border border-border bg-card p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover',
        className
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft transition-colors duration-300 group-hover:bg-primary">
        <Icon
          name={icon}
          size={22}
          aria-hidden="true"
          className="text-primary transition-colors duration-300 group-hover:text-white"
        />
      </div>
      <h3 className="mb-2 text-lg font-bold text-foreground">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
