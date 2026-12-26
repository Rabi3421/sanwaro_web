import 'server-only';

/**
 * Photos and ID documents live in one PRIVATE Supabase Storage bucket. Browsers never talk to it:
 * /api/uploads/[id] checks who is asking, then passes the file on.
 *
 * Set SUPABASE_URL and SUPABASE_SECRET_KEY (server only, never NEXT_PUBLIC_). Without them, files
 * are kept in the `uploads` table, which is fine for development only.
 */
export const BUCKET = 'uploads';

function config() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  return url && key ? { url, key } : null;
}

export const storageReady = () => config() !== null;

async function call(method: string, path: string, init: RequestInit = {}) {
  const c = config();
  if (!c) throw new Error('File storage is not configured');
  return fetch(`${c.url}/storage/v1/${path}`, {
    ...init,
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
    headers: { apikey: c.key, Authorization: `Bearer ${c.key}`, ...init.headers },
  });
}

export async function putFile(path: string, bytes: Uint8Array<ArrayBuffer>, mime: string) {
  const res = await call('POST', `object/${BUCKET}/${path}`, {
    body: bytes,
    headers: { 'Content-Type': mime, 'x-upsert': 'false' },
  });
  if (!res.ok) throw new Error(`File storage refused an upload (${res.status})`);
}

/** null when the file isn't there. */
export async function getFile(path: string): Promise<ArrayBuffer | null> {
  const res = await call('GET', `object/authenticated/${BUCKET}/${path}`);
  if (res.ok) return res.arrayBuffer();
  // Storage answers 400 or 404 for a missing file.
  if (res.status === 404 || res.status === 400) return null;
  throw new Error(`File storage could not be read (${res.status})`);
}

export async function deleteFile(path: string) {
  const res = await call('DELETE', `object/${BUCKET}/${path}`);
  if (!res.ok && res.status !== 404)
    throw new Error(`File storage could not delete (${res.status})`);
}
