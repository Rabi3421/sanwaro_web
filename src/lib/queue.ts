/** Walk-in queue types and wait-time estimates. Pure code: runs on server and in the browser. */

export type QueueStatus = 'WAITING' | 'IN_SERVICE' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface QueueEntry {
  id: string;
  token: number;
  status: QueueStatus;
  customerName: string;
  phone: string | null;
  services: string[];
  durationMin: number;
  priceInr: number;
  /** Waiting: preferred stylist (null = first free). In service / done: who served. */
  staffId: string | null;
  checkedInAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  trackCode: string | null;
  /** Billable lines: the services on this visit with the price charged. */
  lines: BillLine[];
  /** The live (not voided) bill for this visit, if paid. */
  bill: BillInfo | null;
}

export interface BillLine {
  serviceId: string;
  name: string;
  price: number;
}

export type PaymentMode = 'CASH' | 'UPI' | 'CARD';

export interface BillInfo {
  id: string;
  billNo: number;
  total: number;
  discount: number;
  mode: PaymentMode;
  receiptCode: string;
}

export interface QueueStylist {
  userId: string;
  name: string;
  serving: QueueEntry | null;
  /** Off right now (time off or outside their hours); backAt null = not back today. */
  away?: { label: string; backAt: string | null } | null;
}

export interface Estimate {
  /** Expected start time (ms since epoch). */
  startAt: number;
  /** Stylist expected to take them. */
  stylistId: string;
  waitMin: number;
}

/**
 * Simulates the queue: each stylist is free when their current customer's expected
 * time is up (never earlier than now); waiting customers, in token order, go to their
 * preferred stylist or else to whoever is free first.
 */
export function estimateQueue(
  stylists: QueueStylist[],
  waiting: QueueEntry[],
  now: number
): { estimates: Map<string, Estimate>; freeAt: Map<string, number> } {
  const freeAt = new Map<string, number>();
  for (const s of stylists) {
    const cur = s.serving;
    // Someone away takes no one until they're back (and not at all if not back today).
    if (s.away && !cur) {
      if (s.away.backAt) freeAt.set(s.userId, Math.max(now, new Date(s.away.backAt).getTime()));
      continue;
    }
    const expectedEnd = cur?.startedAt
      ? new Date(cur.startedAt).getTime() + cur.durationMin * 60_000
      : now;
    // Running late: assume a few more minutes rather than "free now".
    freeAt.set(s.userId, cur ? Math.max(expectedEnd, now + 5 * 60_000) : now);
  }

  const estimates = new Map<string, Estimate>();
  if (stylists.length === 0) return { estimates, freeAt };

  for (const w of [...waiting].sort((a, b) => a.token - b.token)) {
    const pick = pickStylist(freeAt, w.staffId);
    if (!pick) continue;
    const startAt = freeAt.get(pick)!;
    estimates.set(w.id, {
      startAt,
      stylistId: pick,
      waitMin: Math.max(0, Math.round((startAt - now) / 60_000)),
    });
    freeAt.set(pick, startAt + w.durationMin * 60_000);
  }
  return { estimates, freeAt };
}

/** Preferred stylist if they're on the board, otherwise whoever is free first. */
export function pickStylist(freeAt: Map<string, number>, preferred: string | null): string | null {
  if (preferred && freeAt.has(preferred)) return preferred;
  let best: string | null = null;
  for (const [id, t] of freeAt) if (best === null || t < freeAt.get(best)!) best = id;
  return best;
}

export function formatWait(min: number): string {
  if (min <= 1) return 'Now';
  if (min < 60) return `~${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `~${h} h${m ? ` ${m} min` : ''}`;
}
