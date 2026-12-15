'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import QRCode from 'qrcode';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import type { BillLine, PaymentMode, QueueEntry } from '@/lib/queue';
import type { QueueBoard } from '@/server/queue';
import { createBillAction, finishServiceAction } from '@/server/queue-actions';
import { whatsappLink } from './share';
import { upiUrl } from '@/lib/pos';

const MODES: { value: PaymentMode; label: string; icon: string }[] = [
  { value: 'CASH', label: 'Cash', icon: 'BanknotesIcon' },
  { value: 'UPI', label: 'UPI', icon: 'QrCodeIcon' },
  { value: 'CARD', label: 'Card', icon: 'CreditCardIcon' },
];

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function receiptLink(code: string) {
  return `${typeof window !== 'undefined' ? window.location.origin : ''}/r/${code}`;
}

interface Paid {
  billNo: number;
  total: number;
  receiptCode: string;
  mode: PaymentMode;
}

export default function BillDialog({
  entry,
  board,
  stylistName,
  onClose,
  onDone,
  lockPrices = false,
}: {
  entry: QueueEntry | null;
  board: QueueBoard;
  stylistName: string | null;
  onClose: () => void;
  onDone: () => void;
  /** Menu prices only, no discount (the team, unless the owner allows). */
  lockPrices?: boolean;
}) {
  if (!entry) return null;
  // Remount per visit so the form starts from that visit's services.
  return (
    <BillForm
      key={entry.id}
      entry={entry}
      board={board}
      stylistName={stylistName}
      lockPrices={lockPrices}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function BillForm({
  entry,
  board,
  stylistName,
  onClose,
  onDone,
  lockPrices,
}: {
  entry: QueueEntry;
  board: QueueBoard;
  stylistName: string | null;
  onClose: () => void;
  onDone: () => void;
  lockPrices: boolean;
}) {
  const [lines, setLines] = useState<BillLine[]>(entry.lines);
  const [discount, setDiscount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [received, setReceived] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<Paid | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const subtotal = lines.reduce((a, l) => a + (Number.isFinite(l.price) ? l.price : 0), 0);
  const disc = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const total = subtotal - disc;
  const change = Number(received) > 0 ? Number(received) - total : null;
  const upi = board.salon.upiId;
  const payUrl = useMemo(
    () => (upi && total > 0 ? upiUrl(upi, board.salon.name, total, `Token ${entry.token}`) : null),
    [upi, total, board.salon.name, entry.token]
  );

  useEffect(() => {
    if (mode !== 'UPI' || !payUrl) return;
    let alive = true;
    QRCode.toString(payUrl, {
      type: 'svg',
      margin: 1,
      width: 208,
      color: { dark: '#171717', light: '#ffffff' },
    }).then((svg) => alive && setQr(svg));
    return () => {
      alive = false;
    };
  }, [mode, payUrl]);

  const addable = board.services.filter((s) => !lines.some((l) => l.serviceId === s.id));

  const pay = () =>
    start(async () => {
      setError(null);
      if (lines.some((l) => !Number.isFinite(l.price)))
        return setError('Every service needs a price.');
      const res = await createBillAction({
        appointmentId: entry.id,
        lines: lines.map((l) => ({ serviceId: l.serviceId, price: l.price })),
        discount: disc,
        mode,
      });
      if (!res.ok) return setError(res.error);
      setPaid({ billNo: res.billNo, total: res.total, receiptCode: res.receiptCode, mode });
    });

  const billLater = () =>
    start(async () => {
      const res = await finishServiceAction(entry.id);
      if (!res.ok) return setError(res.error);
      onDone();
    });

  if (paid) {
    const link = receiptLink(paid.receiptCode);
    const text =
      `${board.salon.name}\nBill #${paid.billNo} · Token ${entry.token}\n` +
      lines.map((l) => `${l.name}: ${inr(l.price)}`).join('\n') +
      (disc ? `\nDiscount: -${inr(disc)}` : '') +
      `\nTotal paid: ${inr(paid.total)} (${paid.mode})\n\nReceipt: ${link}\nHow was it? Rate your visit on the receipt. See you again!`;
    return (
      <Modal
        open
        onClose={onDone}
        size="sm"
        title="Paid"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onDone}>
              Done
            </Button>
            {entry.phone && (
              <Button
                href={whatsappLink(entry.phone, text)}
                target="_blank"
                rel="noreferrer"
                icon="ChatBubbleLeftRightIcon"
              >
                Send receipt on WhatsApp
              </Button>
            )}
          </div>
        }
      >
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <Icon name="CheckIcon" size={28} />
          </span>
          <p className="mt-4 font-display text-4xl font-semibold text-foreground">
            {inr(paid.total)}
          </p>
          <p className="mt-1 text-muted-foreground">
            Bill #{paid.billNo} · {MODES.find((m) => m.value === paid.mode)?.label}
          </p>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(link)}
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-dark"
          >
            <Icon name="LinkIcon" size={16} /> Copy receipt link
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`Bill · #${entry.token} ${entry.customerName}`}
      description={stylistName ? `Served by ${stylistName}` : undefined}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {entry.status === 'IN_SERVICE' ? (
            <Button variant="ghost" onClick={billLater} disabled={pending}>
              Done, bill later
            </Button>
          ) : (
            <span />
          )}
          <Button size="lg" icon="CheckIcon" onClick={pay} disabled={pending || lines.length === 0}>
            {pending ? 'Saving…' : `Paid ${inr(total)}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {lines.map((l, i) => (
            <li key={l.serviceId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                {l.name}
              </span>
              {lockPrices ? (
                <span className="text-sm font-semibold text-foreground">{inr(l.price)}</span>
              ) : (
                <label className="flex items-center gap-1 text-sm text-muted-foreground">
                  ₹
                  <input
                    aria-label={`Price for ${l.name}`}
                    inputMode="numeric"
                    value={Number.isFinite(l.price) ? l.price : ''}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '');
                      setLines((all) =>
                        all.map((x, j) =>
                          j === i ? { ...x, price: v === '' ? NaN : Number(v) } : x
                        )
                      );
                    }}
                    className="h-9 w-20 rounded-lg border border-input bg-card px-2 text-right font-semibold text-foreground focus:border-primary focus:outline-none"
                  />
                </label>
              )}
              <button
                type="button"
                aria-label={`Remove ${l.name}`}
                onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger-foreground"
              >
                <Icon name="XMarkIcon" size={16} />
              </button>
            </li>
          ))}
          {addable.length > 0 && (
            <li className="px-4 py-2.5">
              <select
                aria-label="Add a service"
                value=""
                onChange={(e) => {
                  const s = board.services.find((x) => x.id === e.target.value);
                  if (s)
                    setLines((all) => [
                      ...all,
                      { serviceId: s.id, name: s.name, price: s.priceInr },
                    ]);
                }}
                className="w-full cursor-pointer bg-transparent text-sm font-semibold text-primary focus:outline-none"
              >
                <option value="">+ Add a service</option>
                {addable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · ₹{s.priceInr}
                  </option>
                ))}
              </select>
            </li>
          )}
        </ul>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span>{inr(subtotal)}</span>
          </div>
          {!lockPrices && (
            <div className="flex items-center justify-between text-muted-foreground">
              <label htmlFor="bill-discount">Discount</label>
              <span className="flex items-center gap-1">
                − ₹
                <input
                  id="bill-discount"
                  inputMode="numeric"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value.replace(/\D/g, ''))}
                  placeholder="0"
                  className="h-9 w-20 rounded-lg border border-input bg-card px-2 text-right text-foreground focus:border-primary focus:outline-none"
                />
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-border pt-3">
            <span className="font-bold text-foreground">Total</span>
            <span className="font-display text-3xl font-semibold text-foreground">
              {inr(total)}
            </span>
          </div>
        </div>

        <div role="radiogroup" aria-label="Payment mode" className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={mode === m.value}
              onClick={() => setMode(m.value)}
              className={cn(
                'flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition-colors',
                mode === m.value
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-border text-muted-foreground hover:border-primary'
              )}
            >
              <Icon name={m.icon} size={18} />
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'UPI' &&
          (payUrl ? (
            <div className="flex flex-col items-center rounded-2xl bg-muted p-4">
              {qr ? (
                <div
                  className="overflow-hidden rounded-xl bg-white p-2"
                  aria-label={`UPI QR code for ${inr(total)}`}
                  role="img"
                  // SVG generated locally by the qrcode library from our own UPI link.
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
              ) : (
                <div className="h-[224px] w-[224px] animate-pulse rounded-xl bg-white" />
              )}
              <p className="mt-3 text-sm font-semibold text-foreground">
                Scan with any UPI app · {inr(total)}
              </p>
              <p className="text-xs text-muted-foreground">
                Pays {upi} directly. Check the payment on your phone before tapping Paid.
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
              {upi
                ? 'Nothing to pay.'
                : 'No UPI ID saved for this salon yet, so no QR. The owner can add it in Business profile.'}
            </p>
          ))}

        {mode === 'CASH' && (
          <div className="flex items-center justify-between rounded-2xl bg-muted px-4 py-3 text-sm">
            <label htmlFor="bill-received" className="text-muted-foreground">
              Cash received (optional)
            </label>
            <span className="flex items-center gap-3">
              <input
                id="bill-received"
                inputMode="numeric"
                value={received}
                onChange={(e) => setReceived(e.target.value.replace(/\D/g, ''))}
                placeholder={String(total)}
                className="h-9 w-24 rounded-lg border border-input bg-card px-2 text-right text-foreground focus:border-primary focus:outline-none"
              />
              {change !== null && (
                <span
                  className={cn(
                    'font-bold',
                    change < 0 ? 'text-danger-foreground' : 'text-success-foreground'
                  )}
                >
                  {change < 0 ? `${inr(-change)} short` : `Return ${inr(change)}`}
                </span>
              )}
            </span>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
