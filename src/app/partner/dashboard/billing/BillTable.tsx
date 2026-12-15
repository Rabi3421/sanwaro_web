'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Badge from '@/components/ui/Badge';
import Drawer from '@/components/ui/Drawer';
import Icon from '@/components/ui/AppIcon';
import { Textarea } from '@/components/ui/Field';
import { whatsappLink } from '@/components/queue/share';
import { voidBillAction } from '@/server/queue-actions';
import { formatDateTime } from '@/lib/datetime';
import { inr } from '@/lib/pay';

export interface BillRowView {
  id: string;
  billNo: number;
  receiptCode: string | null;
  paidAt: string;
  customerName: string | null;
  customerPhone: string | null;
  stylistName: string | null;
  items: string[];
  subtotal: number;
  discount: number;
  total: number;
  mode: 'CASH' | 'UPI' | 'CARD';
  commission: number;
  voided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  createdByName: string | null;
}

const MODE = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' } as const;

export default function BillTable({
  rows,
  salonName,
  canVoid,
  emptyText,
}: {
  rows: BillRowView[];
  salonName: string;
  canVoid: boolean;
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
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3">Bill</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Services</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Paid by</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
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
                  <td className="px-4 py-3.5 text-right">
                    <p
                      className={
                        r.voided
                          ? 'tabular-nums text-muted-foreground line-through'
                          : 'font-bold tabular-nums text-foreground'
                      }
                    >
                      {inr(r.total)}
                    </p>
                    {r.discount > 0 && (
                      <p className="text-xs tabular-nums text-muted-foreground">
                        −{inr(r.discount)} off
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground">{MODE[r.mode]}</td>
                  <td className="px-4 py-3.5">
                    {r.voided ? (
                      <Badge tone="danger" size="sm">
                        Void
                      </Badge>
                    ) : (
                      <Badge tone="success" size="sm">
                        Paid
                      </Badge>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <BillDrawer
          bill={open}
          salonName={salonName}
          canVoid={canVoid}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function BillDrawer({
  bill,
  salonName,
  canVoid,
  onClose,
}: {
  bill: BillRowView;
  salonName: string;
  canVoid: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const receiptUrl =
    bill.receiptCode && typeof window !== 'undefined'
      ? `${window.location.origin}/r/${bill.receiptCode}`
      : null;
  const share =
    receiptUrl && bill.customerPhone
      ? whatsappLink(
          bill.customerPhone,
          `Thank you for visiting ${salonName}! Your bill #${bill.billNo} for ${inr(bill.total)}: ${receiptUrl}`
        )
      : null;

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
            {canVoid && !voiding && (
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
                <Icon name="ChatBubbleOvalLeftEllipsisIcon" size={16} /> Send on WhatsApp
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
            <dt className="text-xs text-muted-foreground">Stylist</dt>
            <dd className="text-foreground">{bill.stylistName ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd>
              {bill.voided ? (
                <Badge tone="danger" size="sm">
                  Void
                </Badge>
              ) : (
                <Badge tone="success" size="sm">
                  Paid
                </Badge>
              )}
            </dd>
          </div>
        </dl>
      </div>

      {bill.voided && (
        <div className="mt-4 rounded-xl border border-danger-soft bg-danger-soft/50 p-4 text-sm text-danger-foreground">
          <p className="font-bold">Voided {formatDateTime(bill.voidedAt)}</p>
          {bill.voidReason && <p className="mt-1">“{bill.voidReason}”</p>}
        </div>
      )}

      <h3 className="mt-6 text-sm font-bold text-foreground">Services</h3>
      <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
        {bill.items.length ? (
          bill.items.map((name, i) => (
            <li key={`${name}-${i}`} className="px-4 py-2.5 text-foreground">
              {name}
            </li>
          ))
        ) : (
          <li className="px-4 py-2.5 text-muted-foreground">—</li>
        )}
      </ul>

      <dl className="mt-4 space-y-1.5 text-sm">
        <Line label="Subtotal" value={inr(bill.subtotal)} />
        {bill.discount > 0 && <Line label="Discount" value={`−${inr(bill.discount)}`} />}
        <div className="flex justify-between border-t border-border pt-2 text-base">
          <dt className="font-bold text-foreground">Total</dt>
          <dd className="font-bold tabular-nums text-foreground">{inr(bill.total)}</dd>
        </div>
        <Line label={`Paid by ${MODE[bill.mode]}`} value={inr(bill.voided ? 0 : bill.total)} />
        {bill.commission > 0 && (
          <Line
            label={`Commission to ${bill.stylistName ?? 'stylist'}`}
            value={inr(bill.commission)}
          />
        )}
      </dl>
      {bill.createdByName && (
        <p className="mt-4 text-xs text-muted-foreground">Billed by {bill.createdByName}</p>
      )}

      {voiding && (
        <div className="mt-6 rounded-2xl border border-danger/30 p-4">
          <p className="text-sm font-bold text-foreground">Void bill #{bill.billNo}?</p>
          <p className="mt-1 text-xs text-muted-foreground">
            The bill stays on record as void, the stylist’s commission is removed and the visit goes
            back to “To bill” in the queue.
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
