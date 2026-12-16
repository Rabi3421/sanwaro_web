import React from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { PLANS, PRO_FEATURES, type ProFeature } from '@/lib/plans';

/** Shown in place of a Pro page on Basic: what it does and how to get it. */
export default function ProLock({ feature, title }: { feature: ProFeature; title?: string }) {
  const f = PRO_FEATURES[feature];
  return (
    <div className="mx-auto mt-6 max-w-2xl rounded-3xl border border-border bg-card p-8 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <Icon name="LockClosedIcon" size={26} />
      </span>
      <p className="mt-4 text-sm font-bold text-primary-dark">Pro feature</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
        {title ?? f.label}
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-muted-foreground">{f.what}</p>
      <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
        Pro is ₹{PLANS.PRO.monthly} a month: everything in Basic, every kind of staff, your whole
        history, and all marketing tools.
      </p>
      <Link
        href="/partner/dashboard/plan"
        className="btn-primary mt-6 inline-flex h-11 items-center rounded-full px-6 text-sm"
      >
        See plans
      </Link>
    </div>
  );
}

/** Small note shown where Basic sees only recent history. */
export function HistoryNote({ days }: { days: number }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary-soft px-4 py-2.5 text-sm text-primary-dark">
      <Icon name="LockClosedIcon" size={16} />
      Basic shows the last {days} days.
      <Link href="/partner/dashboard/plan" className="font-bold underline">
        Upgrade to Pro for your whole history
      </Link>
    </p>
  );
}
