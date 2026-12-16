'use client';

import React, { useState, useTransition } from 'react';
import Card from '@/components/ui/Card';
import Toggle from '@/components/ui/Toggle';
import { cn } from '@/lib/cn';
import { RATE_INR, type AUTOMATIONS } from '@/lib/whatsapp';
import { PRO_AUTOMATIONS } from '@/lib/plans';
import Link from 'next/link';
import { setAutomationAction } from '../actions';

type Item = (typeof AUTOMATIONS)[number] & { enabled: boolean };

const SAMPLE: Record<string, (salon: string) => string> = {
  BOOKING_CONFIRMED: (s) =>
    `Hi Priya, your booking at ${s} is confirmed for tomorrow at 4:30 pm. Haircut with Asha. See or change it here: …`,
  BOOKING_REMINDER: (s) =>
    `Hi Priya, a reminder of your visit to ${s} today at 4:30 pm. Haircut with Asha. …`,
  RECEIPT: (s) =>
    `Thank you for visiting ${s}, Priya! Bill #128: ₹650. Your receipt, and a quick rating if you have a moment: …`,
  PLAN_EXPIRY: (s) =>
    `Hi Priya, your Gold membership at ${s} ends on 20 Dec. Renew to keep your member prices. …`,
  WIN_BACK: (s) =>
    `Hi Priya, we miss you at ${s}! It has been a while since your last visit. Book a time that suits you: …`,
};

export default function AutomationsList({
  items: initial,
  salonName,
  readOnly,
  pro,
}: {
  items: Item[];
  salonName: string;
  readOnly: boolean;
  pro: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const flip = (key: string, enabled: boolean) => {
    setError(null);
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, enabled } : x)));
    start(async () => {
      const res = await setAutomationAction(key, enabled);
      if (!res.ok) {
        setError(res.error);
        setItems((xs) => xs.map((x) => (x.key === key ? { ...x, enabled: !enabled } : x)));
      }
    });
  };

  return (
    <div className="mt-6 flex flex-col gap-3">
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}
      {items.map((a) => (
        <Card key={a.key} className={cn('flex flex-col gap-3', !a.enabled && 'bg-muted/40')}>
          <Toggle
            checked={a.enabled && (pro || !PRO_AUTOMATIONS.includes(a.key))}
            onChange={(v) => flip(a.key, v)}
            label={a.label}
            description={a.text}
            disabled={readOnly || (!pro && PRO_AUTOMATIONS.includes(a.key))}
          />
          {!pro && PRO_AUTOMATIONS.includes(a.key) && (
            <p className="text-sm text-primary-dark">
              Part of Pro.{' '}
              <Link href="/partner/dashboard/plan" className="font-bold underline">
                See plans
              </Link>
            </p>
          )}
          <p className="rounded-xl bg-[#ECE5DD] px-4 py-3 text-sm text-[#111B21]">
            {SAMPLE[a.key]?.(salonName)}
          </p>
          <p className="text-xs text-muted-foreground">
            About ₹{RATE_INR[a.category]} a message
            {a.category === 'MARKETING' ? ' (counts as an offer)' : ''}.
          </p>
        </Card>
      ))}
    </div>
  );
}
