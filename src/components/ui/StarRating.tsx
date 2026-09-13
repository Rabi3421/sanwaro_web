import React from 'react';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

const STAR_PATH =
  'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';

interface StarRatingProps {
  value: number;
  /** Star size in px. */
  size?: number;
  showValue?: boolean;
  reviewCount?: number;
  className?: string;
}

/** Gold star rating, same star shape as the homepage cards. */
export default function StarRating({
  value,
  size = 12,
  showValue = false,
  reviewCount,
  className,
}: StarRatingProps) {
  const filled = Math.round(value);
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        className="flex items-center gap-0.5"
        role="img"
        aria-label={`Rated ${value.toFixed(1)} out of 5`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <svg
            key={star}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={star <= filled ? 'star-filled' : 'star-empty'}
          >
            <path d={STAR_PATH} />
          </svg>
        ))}
      </span>
      {showValue && (
        <span className="text-xs font-bold tabular-nums text-foreground">{value.toFixed(1)}</span>
      )}
      {reviewCount !== undefined && (
        <span className="text-xs text-muted-foreground">({formatNumber(reviewCount)})</span>
      )}
    </span>
  );
}
