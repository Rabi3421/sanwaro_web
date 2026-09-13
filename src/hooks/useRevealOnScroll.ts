'use client';

import { useEffect, useRef } from 'react';

/**
 * Reveals `.reveal-on-scroll` children with a stagger once the section enters
 * the viewport. Shared version of the pattern used by the homepage sections.
 */
export function useRevealOnScroll<T extends HTMLElement>({
  threshold = 0.1,
  stagger = 100,
}: { threshold?: number; stagger?: number } = {}) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const targets = () => root.querySelectorAll<HTMLElement>('.reveal-on-scroll');

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targets().forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const timers: number[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        targets().forEach((el, i) => {
          timers.push(window.setTimeout(() => el.classList.add('is-visible'), i * stagger));
        });
        observer.disconnect();
      },
      { threshold }
    );

    observer.observe(root);
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [threshold, stagger]);

  return ref;
}
