import 'server-only';
import { createHash } from 'node:crypto';
import { sql } from './db';

/**
 * Shared limits, kept in the database so they hold across every copy of the server. Each hit is
 * counted in one statement BEFORE the work is done, so requests sent at the same moment can't
 * slip past the limit together.
 */

const hashKey = (key: string) => createHash('sha256').update(key).digest('base64url');

export type Limit = { ok: true } | { ok: false; retryAfterSec: number };

/** Counts one hit. Not ok once there have been more than `max` in the window. */
export async function hit(key: string, max: number, windowSec: number): Promise<Limit> {
  const [r] = await sql<{ hits: number; wait: number }[]>`
    insert into rate_limits as r (key, hits, resets_at)
    values (${hashKey(key)}, 1, now() + make_interval(secs => ${windowSec}::int))
    on conflict (key) do update set
      hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
      resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
    returning hits, greatest(1, ceil(extract(epoch from resets_at - now())))::int as wait`;
  return r.hits <= max ? { ok: true } : { ok: false, retryAfterSec: r.wait };
}

/** Starts the count again, e.g. after a correct password. */
export async function clearHits(key: string): Promise<void> {
  await sql`delete from rate_limits where key = ${hashKey(key)}`;
}

/** Removes finished windows. Called by the scheduler. */
export async function pruneRateLimits(): Promise<void> {
  await sql`delete from rate_limits where resets_at < now()`;
}

/**
 * The part of an internet address to limit on. One IPv6 customer usually holds a whole /64
 * block, so its first four groups count as one address.
 */
export function ipBucket(ip: string | null): string | null {
  if (!ip) return null;
  const v = ip.trim().toLowerCase();
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  if (!v.includes(':')) return v;
  const [head, tail] = v.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const fill =
    tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill('0');
  return [...left, ...fill, ...right]
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':');
}
