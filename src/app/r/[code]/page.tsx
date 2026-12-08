import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getReceipt } from '@/server/billing';

export const metadata: Metadata = { title: 'Receipt', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };

/** Public receipt opened from the WhatsApp message. The random code in the link is the key. */
export default async function ReceiptPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = await getReceipt(code);
  if (!r) notFound();

  const when = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(r.paidAt);

  return (
    <main className="flex min-h-screen flex-col items-center bg-background px-5 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card shadow-card">
        <div className="border-b border-dashed border-border px-7 pb-6 pt-7 text-center">
          <p className="font-display text-2xl font-semibold text-foreground">{r.salonName}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {r.salonAddress}, {r.salonCity}
          </p>
          {r.voided && (
            <p className="mt-4 rounded-xl bg-danger-soft px-3 py-2 text-sm font-bold text-danger-foreground">
              This bill was cancelled
            </p>
          )}
        </div>

        <div className="px-7 py-5 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Bill #{r.billNo}</span>
            <span>{when}</span>
          </div>
          {(r.customerName || r.stylistName) && (
            <p className="mt-1 text-muted-foreground">
              {r.customerName && <>For {r.customerName}</>}
              {r.customerName && r.stylistName && ' · '}
              {r.stylistName && <>Served by {r.stylistName}</>}
            </p>
          )}

          <ul className="mt-5 space-y-2">
            {r.lines.map((l, i) => (
              <li key={i} className="flex justify-between text-foreground">
                <span>{l.name}</span>
                <span>{inr(l.price)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-1 border-t border-border pt-4">
            {r.discount > 0 && (
              <>
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{inr(r.subtotal)}</span>
                </div>
                <div className="flex justify-between text-success-foreground">
                  <span>Discount</span>
                  <span>−{inr(r.discount)}</span>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between pt-1">
              <span className="font-bold text-foreground">Total paid</span>
              <span
                className={`font-display text-3xl font-semibold ${r.voided ? 'text-muted-foreground line-through' : 'text-foreground'}`}
              >
                {inr(r.total)}
              </span>
            </div>
            <p className="text-right text-muted-foreground">by {MODE[r.mode] ?? r.mode}</p>
          </div>
        </div>

        <div className="rounded-b-3xl bg-muted px-7 py-4 text-center text-sm text-muted-foreground">
          Thank you for visiting!
        </div>
      </div>
      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        Powered by
        <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={72} height={20} />
      </div>
    </main>
  );
}
