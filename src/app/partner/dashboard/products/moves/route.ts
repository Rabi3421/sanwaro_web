import { requireMembership } from '@/server/auth/roles';
import { listMoves } from '@/server/products';

/** Stock history of one product, for the stock drawer. A GET, so view-only mode can read it. */
export async function GET(req: Request) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/products');
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json([], { status: 400 });
  return Response.json(await listMoves(membership.salonId, id), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
