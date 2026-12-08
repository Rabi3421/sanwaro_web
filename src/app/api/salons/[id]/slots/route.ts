import { type NextRequest } from 'next/server';
import { getSlots } from '@/server/booking';

/** Free start times for a salon on a day: GET ?date=YYYY-MM-DD&services=id,id&staff=id */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const services = (sp.get('services') ?? '').split(',').filter(Boolean).slice(0, 8);
  const staff = sp.get('staff');
  const res = await getSlots(
    id,
    sp.get('date') ?? '',
    services,
    staff && /^[0-9a-f-]{36}$/i.test(staff) ? staff : null
  );
  return Response.json(res, { headers: { 'Cache-Control': 'no-store' } });
}
