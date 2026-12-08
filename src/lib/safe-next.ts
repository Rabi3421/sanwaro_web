/** A local path to go back to after a sign-in step; anything else falls back. */
export function safeNext(next?: string | null, fallback = '/admin') {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}
