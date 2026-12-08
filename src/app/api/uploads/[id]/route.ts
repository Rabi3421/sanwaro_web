import { type NextRequest } from 'next/server';
import { sql } from '@/server/db';
import { getCurrentUser } from '@/server/auth/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response('Not found', { status: 404 });

  const [file] = await sql<
    { mime: string; bytes: Buffer; is_private: boolean; owner_user_id: string | null }[]
  >`
    select mime, bytes, is_private, owner_user_id from uploads where id = ${id}`;
  if (!file) return new Response('Not found', { status: 404 });

  if (file.is_private) {
    const user = await getCurrentUser();
    const allowed = user && (user.id === file.owner_user_id || user.platformRole !== 'USER');
    if (!allowed) return new Response('Not found', { status: 404 });
  }

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': file.is_private
        ? 'private, no-store'
        : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
