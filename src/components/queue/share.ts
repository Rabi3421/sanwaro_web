'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export function trackingLink(code: string) {
  return `${typeof window !== 'undefined' ? window.location.origin : ''}/t/${code}`;
}

/** +91 98765 43210 → https://wa.me/919876543210?text=… */
export function whatsappLink(phone: string, text: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Keeps a queue screen fresh: re-fetches server data every `refreshMs` and ticks the
 * clock every 30 s for timers. Starts from the server's time so the first render matches.
 */
export function useLiveQueue(serverNow: string, refreshMs = 15_000) {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date(serverNow).getTime());

  useEffect(() => {
    setNow(Date.now());
  }, [serverNow]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, refreshMs);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [router, refreshMs]);

  return now;
}

export function minutesSince(iso: string | null, now: number) {
  return iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000)) : 0;
}
