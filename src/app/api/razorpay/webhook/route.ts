import { NextResponse, type NextRequest } from 'next/server';
import { webhookSignatureOk } from '@/server/razorpay';
import { handleRazorpayEvent } from '@/server/plan-payments';

/**
 * Razorpay's webhook (Dashboard → Webhooks): payment.captured, payment.failed, order.paid and,
 * when auto-capture is off, payment.authorized. Signed with RAZORPAY_WEBHOOK_SECRET. Applying a
 * payment twice does nothing, so Razorpay's retries are safe.
 */
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!webhookSignatureOk(raw, req.headers.get('x-razorpay-signature')))
    return new NextResponse('Bad signature', { status: 401 });
  let body: Parameters<typeof handleRazorpayEvent>[0];
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse('Bad JSON', { status: 400 });
  }
  try {
    const result = await handleRazorpayEvent(body);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    // Razorpay retries on errors.
    console.error('razorpay webhook failed', e);
    return new NextResponse('Error', { status: 500 });
  }
}
