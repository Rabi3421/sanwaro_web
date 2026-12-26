import { type NextRequest } from 'next/server';
import { sql } from '@/server/db';
import { getCurrentUser } from '@/server/auth/session';
import { getFile } from '@/server/storage';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response('Not found', { status: 404 });

  const [file] = await sql<
    {
      mime: string;
      bytes: Buffer | null;
      storage_path: string | null;
      is_private: boolean;
      owner_user_id: string | null;
    }[]
  >`
    select mime, bytes, storage_path, is_private, owner_user_id from uploads where id = ${id}`;
  if (!file) return new Response('Not found', { status: 404 });

  if (file.is_private) {
    const user = await getCurrentUser();
    // Sanwaro staff see ID documents only after two-step sign-in, like the rest of /admin.
    const allowed =
      user &&
      (user.id === file.owner_user_id || (user.platformRole !== 'USER' && user.mfaVerified));
    if (!allowed) return new Response('Not found', { status: 404 });
  }

  const body = file.storage_path
    ? await getFile(file.storage_path)
    : file.bytes && new Uint8Array(file.bytes);
  if (!body) return new Response('Not found', { status: 404 });

  return new Response(body, {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': file.is_private
        ? 'private, no-store'
        : 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
