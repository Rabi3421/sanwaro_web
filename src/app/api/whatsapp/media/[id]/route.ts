import { NextResponse, type NextRequest } from 'next/server';
import { requireMembership } from '@/server/auth/roles';
import { mediaFor } from '@/server/inbox';
import { fetchMedia } from '@/server/whatsapp';

/** A photo, voice note or file a client sent, for the owner of the salon it came to. */
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/whatsapp/inbox');
  const media = await mediaFor(membership.salonId, id);
  if (!media) return new NextResponse('Not found', { status: 404 });
  const file = await fetchMedia(media.id).catch(() => null);
  if (!file) return new NextResponse('This file isn’t available any more.', { status: 404 });
  // Photos, voice notes and videos play in the page; anything else (a client could send an
  // HTML file) is downloaded, never shown on our site.
  const playable = /^(image|audio|video)\//.test(file.type) && !file.type.includes('svg');
  return new NextResponse(file.data, {
    headers: {
      'Content-Type': playable ? file.type : 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': playable ? 'inline' : 'attachment',
    },
  });
}
