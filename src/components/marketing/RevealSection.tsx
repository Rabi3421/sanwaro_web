'use client';

import React from 'react';
import { useRevealOnScroll } from '@/hooks/useRevealOnScroll';

interface RevealSectionProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
  threshold?: number;
  stagger?: number;
}

/**
 * Wrapper that reveals its `.reveal-on-scroll` children with a stagger, matching the
 * homepage motion. Lets server-rendered pages use the animation without their own effects.
 */
export default function RevealSection({
  as = 'section',
  threshold,
  stagger,
  children,
  ...props
}: RevealSectionProps) {
  const ref = useRevealOnScroll<HTMLElement>({ threshold, stagger });
  return React.createElement(as, { ...props, ref }, children);
}
