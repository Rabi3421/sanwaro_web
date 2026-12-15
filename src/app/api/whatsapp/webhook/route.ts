import { NextResponse, type NextRequest } from 'next/server';
import { handleWebhook, signatureOk, verifyChallenge, type WebhookBody } from '@/server/whatsapp';
import { handleInbound } from '@/server/inbox';

/** Meta's WhatsApp webhook: delivery receipts, clients' messages, STOP/START and template reviews. */
export const dynamic = 'force-dynamic';

/** Meta checks the URL once, when it is saved in the app's webhook settings. */
export function GET(req: NextRequest) {
  const challenge = verifyChallenge(req.nextUrl.searchParams);
  if (challenge === null) return new NextResponse('Forbidden', { status: 403 });
  return new NextResponse(challenge, { headers: { 'Content-Type': 'text/plain' } });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get('x-hub-signature-256')))
    return new NextResponse('Bad signature', { status: 401 });
  let body: WebhookBody;
  try {
    body = JSON.parse(raw) as WebhookBody;
  } catch {
    return new NextResponse('Bad JSON', { status: 400 });
  }
  try {
    await handleWebhook(body);
    await handleInbound(body);
  } catch (e) {
    // Meta retries on errors; log and let it try again.
    console.error('whatsapp webhook failed', e);
    return new NextResponse('Error', { status: 500 });
  }
  return new NextResponse('OK');
}
