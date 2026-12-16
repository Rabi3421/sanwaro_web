'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button, { type ButtonVariant } from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Field';
import {
  approvePaymentAction,
  endPlanAction,
  extendTrialAction,
  giveFreeTimeAction,
  recordRefundAction,
} from '@/app/admin/actions';

type Kind = 'extend' | 'free' | 'end' | 'refund' | 'approve';

const COPY: Record<
  Kind,
  {
    label: string;
    icon: string;
    variant: ButtonVariant;
    title: string;
    description: string;
    go: string;
  }
> = {
  extend: {
    label: 'Extend trial',
    icon: 'ClockIcon',
    variant: 'secondary',
    title: 'Extend the free trial',
    description:
      'Adds days of free Pro. Only while nothing is paid ahead. The owner gets an email.',
    go: 'Extend trial',
  },
  free: {
    label: 'Give free time',
    icon: 'GiftIcon',
    variant: 'secondary',
    title: 'Give free time',
    description:
      'Works like a payment of ₹0: it starts after the trial or after what is already paid. Giving Pro turns Basic days already paid into Pro. The owner gets an email.',
    go: 'Give free time',
  },
  end: {
    label: 'End plan now',
    icon: 'StopCircleIcon',
    variant: 'danger',
    title: 'End this salon’s plan now?',
    description:
      'Ends the trial or paid term today, e.g. after a full refund. Nothing is deleted. Without grace, new bookings, walk-ins and sales pause straight away and the team is cut to Basic’s limits.',
    go: 'End plan',
  },
  refund: {
    label: 'Record refund',
    icon: 'ReceiptRefundIcon',
    variant: 'ghost',
    title: 'Record a refund',
    description:
      'Make the refund in the Razorpay dashboard first, then record it here. The plan doesn’t change; end it separately if needed.',
    go: 'Record refund',
  },
  approve: {
    label: 'Apply plan',
    icon: 'CheckIcon',
    variant: 'primary',
    title: 'Apply this payment?',
    description:
      'Gives the salon the plan this payment was for, as if it had gone through normally, and issues a receipt.',
    go: 'Apply plan',
  },
};

type Result = { ok: true } | { ok: false; error: string };

export default function PlanAdminButton({
  kind,
  target,
  maxRefund,
  size = 'md',
}: {
  kind: Kind;
  /** salon id for extend / free / end, payment id for refund / approve */
  target: string;
  maxRefund?: number;
  size?: 'sm' | 'md';
}) {
  const c = COPY[kind];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(kind === 'extend' ? '7' : '30');
  const [plan, setPlan] = useState('PRO');
  const [skipGrace, setSkipGrace] = useState(false);
  const [amount, setAmount] = useState(String(maxRefund ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = (): Promise<Result> => {
    if (kind === 'extend') return extendTrialAction(target, Number(days), reason);
    if (kind === 'free') return giveFreeTimeAction(target, plan, Number(days), reason);
    if (kind === 'end') return endPlanAction(target, skipGrace, reason);
    if (kind === 'refund') return recordRefundAction(target, Number(amount), reason);
    return approvePaymentAction(target, reason);
  };

  return (
    <>
      <Button
        size={size}
        variant={c.variant}
        icon={c.icon}
        onClick={() => {
          setOpen(true);
          setError(null);
          setReason('');
        }}
      >
        {c.label}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={c.title}
        description={c.description}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={kind === 'end' ? 'danger' : 'primary'}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await run();
                  if (!res.ok) return setError(res.error);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? 'Saving…' : c.go}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {kind === 'free' && (
            <Select label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="PRO">Pro</option>
              <option value="BASIC">Basic</option>
            </Select>
          )}
          {(kind === 'extend' || kind === 'free') && (
            <Input
              label="Days"
              type="number"
              min={1}
              max={kind === 'extend' ? 90 : 366}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              required
            />
          )}
          {kind === 'refund' && (
            <Input
              label="Amount refunded (₹)"
              type="number"
              min={1}
              max={maxRefund}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              hint={maxRefund ? `Up to ₹${maxRefund}.` : undefined}
              required
            />
          )}
          {kind === 'end' && (
            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary"
                checked={skipGrace}
                onChange={(e) => setSkipGrace(e.target.checked)}
              />
              <span>
                <b>Skip the 3-day grace.</b> New bookings pause now instead of in 3 days.
              </span>
            </label>
          )}
          <Textarea
            label="Reason"
            hint="Kept in the plan history and the audit log."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[88px]"
            required
            autoFocus
          />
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
    </>
  );
}
