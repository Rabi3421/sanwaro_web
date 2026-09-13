import React from 'react';
import AppImage from '@/components/ui/AppImage';
import { cn } from '@/lib/cn';
import { getInitials } from '@/lib/format';
import { staffColorClasses } from '@/lib/staff-colors';
import type { StaffColorIndex } from '@/types/partner';

const sizes = {
  xs: { box: 'h-7 w-7 text-[10px]', px: 28 },
  sm: { box: 'h-9 w-9 text-xs', px: 36 },
  md: { box: 'h-11 w-11 text-sm', px: 44 },
  lg: { box: 'h-16 w-16 text-lg', px: 64 },
};

interface AvatarProps {
  name: string;
  src?: string;
  size?: keyof typeof sizes;
  /** Adds the staff member's calendar colour as a ring. */
  colorIndex?: StaffColorIndex;
  className?: string;
}

/** Photo avatar with a warm initials fallback. */
export default function Avatar({ name, src, size = 'sm', colorIndex, className }: AvatarProps) {
  const { box, px } = sizes[size];
  return (
    <span
      className={cn(
        'relative inline-flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft font-bold text-primary-dark',
        box,
        colorIndex &&
          cn('ring-2 ring-offset-2 ring-offset-card', staffColorClasses[colorIndex].ring),
        className
      )}
    >
      {src ? (
        <AppImage
          src={src}
          alt={name}
          width={px}
          height={px}
          className="h-full w-full object-cover"
        />
      ) : (
        <>
          <span aria-hidden="true">{getInitials(name)}</span>
          <span className="sr-only">{name}</span>
        </>
      )}
    </span>
  );
}
