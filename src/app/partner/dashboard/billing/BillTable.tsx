'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Badge from '@/components/ui/Badge';
import Drawer from '@/components/ui/Drawer';
import Icon from '@/components/ui/AppIcon';
import { Textarea } from '@/components/ui/Field';
import { whatsappLink } from '@/components/queue/share';
import { voidBillAction } from '@/server/queue-actions';
import { addPaymentAction } from '../pos/actions';
import { formatDateTime } from '@/lib/datetime';
import { inr } from '@/lib/pay';
import { cn } from '@/lib/cn';
import { PAY_MODES, type PayMode } from '@/lib/pos';
import type { BillRow } from '@/server/bill-list';

export type BillRowView = Omit<BillRow, 'paidAt' | 'voidedAt'> & {
  paidAt: string;
  voidedAt: string | null;
};

const MODE: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };

function StatusBadge({ bill }: { bill: BillRowView }) {
  if (bill.voided)
    return (
      <Badge tone="danger" size="sm">
        Void
      </Badge>
    );
  if (bill.status === 'PAID')
    return (
      <Badge tone="success" size="sm">
        Paid
      </Badge>
    );
  if (bill.status === 'PARTIAL')
    return (
      <Badge tone="warning" size="sm">
        Part paid
      </Badge>
    );
  return (
    <Badge tone="warning" size="sm">
      Due
    </Badge>
  );
}

export default function BillTable({
  rows,
  salonName,
  canEdit,
  emptyText,
}: {
  rows: BillRowView[];
  salonName: string;
  canEdit: boolean;
  emptyText: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.id === openId) ?? null;

  if (rows.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border border-border bg-card px-6 py-14 text-center">
        <Icon name="ReceiptPercentIcon" size={32} className="mx-auto text-muted-foreground" />
        <p className="mt-3 text-sm text-muted-foreground">{emptyText}</p>
      </div>
    );
  }

  return (
    <>
      <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3">Bill</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const owes = !r.voided && r.balance > 0;
                return (
                  <tr
                    key={r.id}
                    className="cursor-pointer transition-colors hover:bg-muted/40"
                    onClick={() => setOpenId(r.id)}
                  >
                    <td className="px-5 py-3.5 font-semibold tabular-nums text-foreground">
                      #{r.billNo}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-foreground">{r.customerName ?? 'Walk-in'}</p>
                      {r.customerPhone && (
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {r.customerPhone}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                      {formatDateTime(r.paidAt)}
                    </td>
                    <td className="max-w-[220px] px-4 py-3.5">
                      <p className="truncate text-foreground">{r.items.join(', ') || '—'}</p>
                      {r.stylistName && (
                        <p className="truncate text-xs text-muted-foreground">by {r.stylistName}</p>
                      )}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3.5 text-right tabular-nums',
                        r.voided
                          ? 'text-muted-foreground line-through'
                          : 'font-bold text-foreground'
                      )}
                    >
                      {inr(r.total + r.tip)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-success-foreground">
                      {inr(r.paid)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3.5 text-right tabular-nums',
                        owes ? 'font-bold text-warning-foreground' : 'text-muted-foreground'
                      )}
                    >
                      {inr(r.voided ? 0 : r.balance)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge bill={r} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      {owes && canEdit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenId(r.id);
                          }}
                          className="mr-2 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-dark"
                        >
                          Collect
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenId(r.id);
                        }}
                        className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-bold text-foreground hover:border-primary hover:text-primary"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <BillDrawer
          key={open.id}
          bill={open}
          salonName={salonName}
          canEdit={canEdit}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function BillDrawer({
  bill,
  salonName,
  canEdit,
  onClose,
}: {
  bill: BillRowView;
  salonName: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const [payMode, setPayMode] = useState<PayMode>('CASH');
  const [payAmount, setPayAmount] = useState(String(bill.balance));
  const [payError, setPayError] = useState('');

  const owes = !bill.voided && bill.balance > 0;
  const receiptUrl =
    bill.receiptCode && typeof window !== 'undefined'
      ? `${window.location.origin}/r/${bill.receiptCode}`
      : null;
  const share =
    receiptUrl && bill.customerPhone
      ? whatsappLink(
          bill.customerPhone,
          owes
            ? `Hello from ${salonName}. Bill #${bill.billNo}: ${inr(bill.balance)} is still to pay. Details: ${receiptUrl}`
            : `Thank you for visiting ${salonName}! Your bill #${bill.billNo} for ${inr(bill.total + bill.tip)}: ${receiptUrl}`
        )
      : null;

  const collect = () =>
    start(async () => {
      setPayError('');
      const amount = Number(payAmount);
      if (!Number.isInteger(amount) || amount <= 0) return setPayError('Enter whole rupees.');
      const res = await addPaymentAction({ billId: bill.id, mode: payMode, amount });
      if (!res.ok) return setPayError(res.error);
      router.refresh();
    });

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Bill #${bill.billNo}`}
      description={formatDateTime(bill.paidAt)}
      size="lg"
      footer={
        bill.voided ? undefined : (
          <>
            {canEdit && !voiding && (
              <button
                type="button"
                onClick={() => setVoiding(true)}
                className="mr-auto rounded-full px-4 py-2 text-sm font-semibold text-danger-foreground hover:bg-danger-soft"
              >
                Void bill
              </button>
            )}
            {share && (
              <a
                href={share}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-foreground hover:bg-muted"
              >
                <Icon name="ChatBubbleOvalLeftEllipsisIcon" size={16} />
                {owes ? 'Send reminder' : 'Send on WhatsApp'}
              </a>
            )}
            {bill.receiptCode && (
              <a
                href={`/r/${bill.receiptCode}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary-dark"
              >
                <Icon name="PrinterIcon" size={16} /> Receipt
              </a>
            )}
          </>
        )
      }
    >
      <div className="rounded-2xl bg-muted/60 p-4 text-sm">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <dt className="text-xs text-muted-foreground">Customer</dt>
            <dd className="font-semibold text-foreground">{bill.customerName ?? 'Walk-in'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Phone</dt>
            <dd className="tabular-nums text-foreground">{bill.customerPhone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Billed by</dt>
            <dd className="text-foreground">{bill.createdByName ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd>
              <StatusBadge bill={bill} />
            </dd>
          </div>
        </dl>
      </div>

      {bill.voided && (
        <div className="mt-4 rounded-xl bg-danger-soft p-4 text-sm text-danger-foreground">
          <p className="font-bold">Voided {formatDateTime(bill.voidedAt)}</p>
          {bill.voidReason && <p className="mt-1">“{bill.voidReason}”</p>}
        </div>
      )}

      <h3 className="mt-6 text-sm font-bold text-foreground">Items</h3>
      <div className="mt-2 overflow-hidden rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2">Item</th>
              <th className="px-2 py-2 text-right">Qty</th>
              <th className="px-2 py-2 text-right">Price</th>
              <th className="px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {bill.lines.map((l, i) => (
              <tr key={i}>
                <td className="px-3 py-2.5">
                  <p className="text-foreground">{l.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      l.stylist && `by ${l.stylist}`,
                      l.discount > 0 && `−${inr(l.discount)} off`,
                      l.tax > 0 && `GST ${inr(l.tax)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">{l.qty}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{inr(l.unitPrice)}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                  {inr(l.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="mt-4 space-y-1.5 text-sm">
        <Line label="Subtotal" value={inr(bill.subtotal)} />
        {bill.discount - bill.offerDiscount - bill.pointsUsed > 0 && (
          <Line
            label="Discount"
            value={`−${inr(bill.discount - bill.offerDiscount - bill.pointsUsed)}`}
          />
        )}
        {bill.pointsUsed > 0 && (
          <Line label={`Points (${bill.pointsUsed})`} value={`−${inr(bill.pointsUsed)}`} />
        )}
        {bill.offerDiscount > 0 && (
          <Line label={`Offer ${bill.offer ?? ''}`} value={`−${inr(bill.offerDiscount)}`} />
        )}
        {bill.tax > 0 && <Line label="Includes GST" value={inr(bill.tax)} />}
        {bill.tip > 0 && <Line label="Tip" value={inr(bill.tip)} />}
        <div className="flex justify-between border-t border-border pt-2 text-base">
          <dt className="font-bold text-foreground">Total</dt>
          <dd className="font-bold tabular-nums text-foreground">{inr(bill.total + bill.tip)}</dd>
        </div>
        {bill.commission > 0 && <Line label="Staff commission" value={inr(bill.commission)} />}
        {bill.gstin && <Line label="GSTIN" value={bill.gstin} />}
      </dl>

      <h3 className="mt-6 text-sm font-bold text-foreground">Payments</h3>
      <ul className="mt-2 divide-y divide-border rounded-xl border border-border text-sm">
        {bill.payments.length ? (
          bill.payments.map((p, i) => (
            <li key={i} className="flex items-center justify-between px-3 py-2.5">
              <span className="text-foreground">
                {MODE[p.mode]}
                <span className="ml-2 text-xs text-muted-foreground">
                  {formatDateTime(p.paidAt)}
                  {p.reference && ` · ${p.reference}`}
                </span>
              </span>
              <span className="font-semibold tabular-nums text-success-foreground">
                {inr(p.amount)}
              </span>
            </li>
          ))
        ) : (
          <li className="px-3 py-2.5 text-muted-foreground">Nothing paid yet.</li>
        )}
        {owes && (
          <li className="flex items-center justify-between bg-warning-soft px-3 py-2.5 font-bold text-warning-foreground">
            <span>Balance to collect</span>
            <span className="tabular-nums">{inr(bill.balance)}</span>
          </li>
        )}
      </ul>

      {owes && canEdit && (
        <div className="mt-4 rounded-2xl border border-primary/30 bg-primary-soft/30 p-4">
          <p className="text-sm font-bold text-foreground">Collect payment</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PAY_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setPayMode(m.value)}
                aria-pressed={payMode === m.value}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold',
                  payMode === m.value
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:border-primary'
                )}
              >
                <Icon name={m.icon} size={16} /> {m.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Amount</span>
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                ₹
              </span>
              <input
                inputMode="numeric"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value.replace(/\D/g, ''))}
                className="h-11 w-full rounded-xl border border-border bg-card pl-7 pr-3 tabular-nums focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="button"
              disabled={pending}
              onClick={collect}
              className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary-dark disabled:opacity-60"
            >
              {pending ? 'Saving…' : 'Collect'}
            </button>
          </div>
          {payError && <p className="mt-2 text-sm text-danger-foreground">{payError}</p>}
        </div>
      )}

      {voiding && (
        <div className="mt-6 rounded-2xl border border-danger/30 p-4">
          <p className="text-sm font-bold text-foreground">Void bill #{bill.billNo}?</p>
          <p className="mt-1 text-xs text-muted-foreground">
            The bill stays on record as void and staff commission is removed. A visit from the queue
            goes back to “To bill”. Money already received is not refunded automatically.
          </p>
          <Textarea
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={200}
            containerClassName="mt-3"
            error={error || undefined}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVoiding(false)}
              className="rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted"
            >
              Keep bill
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await voidBillAction(bill.id, reason);
                  if (!res.ok) return setError(res.error);
                  setVoiding(false);
                  router.refresh();
                })
              }
              className="rounded-full bg-danger px-4 py-2 text-sm font-bold text-white hover:bg-danger-foreground disabled:opacity-60"
            >
              {pending ? 'Voiding…' : 'Void bill'}
            </button>
          </div>
        </div>
      )}
    </Drawer>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
