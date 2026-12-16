import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Razorpay over its REST API (no SDK): create an order, look up and capture a payment, and check
 * signatures. Keys come from RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET; webhooks are signed with
 * RAZORPAY_WEBHOOK_SECRET. Test keys start rzp_test_, live keys rzp_live_; a production build
 * ignores test keys unless RAZORPAY_ALLOW_TEST=1.
 */

const API = 'https://api.razorpay.com/v1';

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string | null;
  live: boolean;
}

export function razorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  const live = keyId.startsWith('rzp_live_');
  // On the real site, test keys would hand out plans for fake money: refuse them unless asked.
  if (!live && process.env.NODE_ENV === 'production' && process.env.RAZORPAY_ALLOW_TEST !== '1')
    return null;
  return {
    keyId,
    keySecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null,
    live,
  };
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const c = razorpayConfig();
  if (!c) throw new Error('Razorpay isn’t set up (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).');
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.keyId}:${c.keySecret}`).toString('base64')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { description?: string };
  };
  if (!res.ok)
    throw new Error(`Razorpay ${res.status}: ${json.error?.description ?? 'request failed'}`);
  return json;
}

export interface RzpOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

export interface RzpPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  /** created, authorized, captured, refunded, failed */
  status: string;
  method?: string;
  error_description?: string | null;
}

/** amount is in paise. */
export const createOrder = (amount: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>('POST', '/orders', { amount, currency: 'INR', receipt, notes });

export const fetchPayment = (id: string) =>
  call<RzpPayment>('GET', `/payments/${encodeURIComponent(id)}`);

export const capturePayment = (id: string, amount: number) =>
  call<RzpPayment>('POST', `/payments/${encodeURIComponent(id)}/capture`, {
    amount,
    currency: 'INR',
  });

function sameHex(expected: string, given: string | null | undefined) {
  if (!given || !/^[0-9a-f]+$/i.test(given)) return false;
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(given, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The signature Checkout hands the browser after a payment: HMAC(order_id|payment_id). */
export function checkoutSignatureOk(orderId: string, paymentId: string, signature: string) {
  const c = razorpayConfig();
  if (!c) return false;
  const want = createHmac('sha256', c.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return sameHex(want, signature);
}

/** X-Razorpay-Signature on webhooks: HMAC of the raw body with the webhook secret. */
export function webhookSignatureOk(raw: string, signature: string | null) {
  const secret = razorpayConfig()?.webhookSecret;
  if (!secret) return false;
  return sameHex(createHmac('sha256', secret).update(raw).digest('hex'), signature);
}
