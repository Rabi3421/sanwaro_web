'use client';

import { useEffect, useState } from 'react';

/**
 * The viewer's current date, available after mount (null during server render).
 * Date-relative mock data should wait for this so server and client HTML match.
 */
export function useToday(): Date | null {
  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    setToday(new Date());
  }, []);

  return today;
}
