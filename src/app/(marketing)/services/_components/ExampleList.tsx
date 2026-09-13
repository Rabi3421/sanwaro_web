import React from 'react';
import { cn } from '@/lib/cn';

interface ExampleListProps {
  examples: string[];
  size?: 'sm' | 'md';
}

/** Example treatments for a category, shown as pills. */
export default function ExampleList({ examples, size = 'md' }: ExampleListProps) {
  return (
    <div>
      <p className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        Typical services
      </p>
      <ul className="flex flex-wrap gap-2">
        {examples.map((example) => (
          <li
            key={example}
            className={cn(
              'rounded-full border border-border bg-card font-medium text-foreground',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
            )}
          >
            {example}
          </li>
        ))}
      </ul>
    </div>
  );
}
