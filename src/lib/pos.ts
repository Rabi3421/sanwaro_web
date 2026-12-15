/** POS maths shared by the browser (live preview) and the server (the real numbers). */

export type PosMode = 'WALK_IN' | 'SETTLE' | 'SELL';
export type PayMode = 'CASH' | 'UPI' | 'CARD';

export const PAY_MODES: { value: PayMode; label: string; icon: string }[] = [
  { value: 'CASH', label: 'Cash', icon: 'BanknotesIcon' },
  { value: 'UPI', label: 'UPI', icon: 'QrCodeIcon' },
  { value: 'CARD', label: 'Card', icon: 'CreditCardIcon' },
];

export const TIP_PRESETS = [20, 50, 100];

/** GST already inside a GST-inclusive price, e.g. ₹118 at 18% → ₹18. */
export function gstInside(total: number, ratePct: number) {
  return ratePct > 0 ? Math.round((total * ratePct) / (100 + ratePct)) : 0;
}

export interface CartLineLike {
  qty: number;
  unitPrice: number;
  discount: number;
}

export function cartTotals(lines: CartLineLike[], tip: number, gstRate: number) {
  const subtotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const discount = lines.reduce((a, l) => a + Math.min(l.discount, l.qty * l.unitPrice), 0);
  const total = subtotal - discount;
  const tax = lines.reduce(
    (a, l) =>
      a + gstInside(l.qty * l.unitPrice - Math.min(l.discount, l.qty * l.unitPrice), gstRate),
    0
  );
  return { subtotal, discount, total, tax, due: total + tip };
}

/** UPI deep link that any UPI app (GPay, PhonePe, Paytm, BHIM) understands, with the amount filled in. */
export function upiUrl(upiId: string, payee: string, amount: number, note: string) {
  const q = new URLSearchParams({
    pa: upiId,
    pn: payee,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: note,
  });
  return `upi://pay?${q.toString()}`;
}
