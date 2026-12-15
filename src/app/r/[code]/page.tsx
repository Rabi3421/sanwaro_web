import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getReceipt } from '@/server/billing';
import { reviewForReceipt } from '@/server/reviews';
import RateVisit from './RateVisit';

export const metadata: Metadata = { title: 'Receipt', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };

/** Public receipt opened from the WhatsApp message. The random code in the link is the key. */
export default async function ReceiptPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [r, review] = await Promise.all([getReceipt(code), reviewForReceipt(code)]);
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
              <li key={i} className="text-foreground">
                <div className="flex justify-between gap-3">
                  <span>
                    {l.name}
                    {l.qty > 1 && (
                      <span className="text-muted-foreground">
                        {' '}
                        × {l.qty} @ {inr(l.unitPrice)}
                      </span>
                    )}
                  </span>
                  <span>{inr(l.qty * l.unitPrice)}</span>
                </div>
                {l.discount > 0 && (
                  <div className="flex justify-between text-xs text-success-foreground">
                    <span>Discount</span>
                    <span>−{inr(l.discount)}</span>
                  </div>
                )}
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
                {r.discount - r.offerDiscount - r.pointsUsed > 0 && (
                  <div className="flex justify-between text-success-foreground">
                    <span>Discount</span>
                    <span>−{inr(r.discount - r.offerDiscount - r.pointsUsed)}</span>
                  </div>
                )}
                {r.offerDiscount > 0 && (
                  <div className="flex justify-between text-success-foreground">
                    <span>Offer {r.offerCode ?? r.offerName}</span>
                    <span>−{inr(r.offerDiscount)}</span>
                  </div>
                )}
                {r.pointsUsed > 0 && (
                  <div className="flex justify-between text-success-foreground">
                    <span>Paid with {r.pointsUsed.toLocaleString('en-IN')} points</span>
                    <span>−{inr(r.pointsUsed)}</span>
                  </div>
                )}
              </>
            )}
            {r.tax > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Includes GST {r.gstRate ? `${r.gstRate}%` : ''}</span>
                <span>{inr(r.tax)}</span>
              </div>
            )}
            {r.tip > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Tip</span>
                <span>{inr(r.tip)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1">
              <span className="font-bold text-foreground">Total</span>
              <span
                className={`font-display text-3xl font-semibold ${r.voided ? 'text-muted-foreground line-through' : 'text-foreground'}`}
              >
                {inr(r.total + r.tip)}
              </span>
            </div>
            {r.payments.map((p, i) => (
              <div key={i} className="flex justify-between text-muted-foreground">
                <span>Paid by {MODE[p.mode] ?? p.mode}</span>
                <span>{inr(p.amount)}</span>
              </div>
            ))}
            {!r.voided && r.status !== 'PAID' && (
              <div className="mt-2 flex justify-between rounded-xl bg-warning-soft px-3 py-2 font-bold text-warning-foreground">
                <span>Balance to pay</span>
                <span>{inr(r.total + r.tip - r.paid)}</span>
              </div>
            )}
            {r.gstin && <p className="pt-2 text-xs text-muted-foreground">GSTIN {r.gstin}</p>}
          </div>
        </div>

        <div className="rounded-b-3xl bg-muted px-7 py-4 text-center text-sm text-muted-foreground">
          Thank you for visiting!
          {!r.voided && r.pointsEarned > 0 && (
            <p className="mt-1 font-semibold text-primary-dark">
              You earned {r.pointsEarned.toLocaleString('en-IN')} loyalty points, worth ₹
              {r.pointsEarned.toLocaleString('en-IN')} on a future visit.
            </p>
          )}
        </div>
      </div>
      {review && (review.canReview || review.rating !== null) && (
        <div className="mt-6 w-full max-w-sm">
          {review.canReview ? (
            <RateVisit
              code={code}
              salonName={r.salonName}
              rating={review.rating}
              body={review.body}
              reply={review.reply}
            />
          ) : (
            <p className="text-center text-sm text-muted-foreground">
              You rated this visit {review.rating} out of 5.
            </p>
          )}
        </div>
      )}
      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        Powered by
        <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={72} height={20} />
      </div>
    </main>
  );
}
