import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { PLANS, statusLabel, type SubStatus } from '@/lib/plans';

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** The trial or plan at a glance: big countdown, progress and what to do next. */
export default function TrialCard({ s, compact = false }: { s: SubStatus; compact?: boolean }) {
  const label = statusLabel(s);
  const big =
    s.state === 'TRIAL'
      ? s.daysLeft <= 0
        ? 'Trial ends today'
        : `${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left`
      : s.state === 'ACTIVE'
        ? `${PLANS[s.paidPlan!].name} plan`
        : s.state === 'GRACE'
          ? `${s.graceDaysLeft} day${s.graceDaysLeft === 1 ? '' : 's'} to choose a plan`
          : 'Your plan has expired';
  const line =
    s.state === 'TRIAL'
      ? `Free trial with every Pro feature until ${day(s.endsAt)}. Then Basic is ₹${PLANS.BASIC.monthly} a month and Pro ₹${PLANS.PRO.monthly}.`
      : s.state === 'ACTIVE'
        ? `₹${PLANS[s.paidPlan!].monthly} a month · paid until ${day(s.endsAt)}.`
        : s.state === 'GRACE'
          ? `Your ${s.paidPlan ? 'plan' : 'free trial'} ended on ${day(s.endsAt)}. Everything still works until ${day(s.graceEndsAt)}; choose a plan to keep taking new bookings.`
          : `It ended on ${day(s.endsAt)}. Existing bookings and records are safe; choose a plan to take new bookings again.`;
  const bad = label.tone === 'bad';
  return (
    <div
      className={cn(
        'rounded-3xl p-6 md:p-7',
        bad ? 'bg-danger-soft text-danger-foreground' : 'bg-primary-deep text-white'
      )}
    >
      <p className={cn('text-sm font-semibold', bad ? '' : 'text-gold')}>
        {s.state === 'TRIAL' ? 'Free trial · Pro' : s.state === 'ACTIVE' ? 'Your plan' : 'Plan'}
      </p>
      <p className="mt-1 font-display text-3xl font-semibold md:text-4xl">{big}</p>
      {(s.state === 'TRIAL' || s.state === 'ACTIVE') && (
        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/20"
          role="progressbar"
          aria-label="Time used"
          aria-valuenow={Math.round(s.used * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-gold"
            style={{ width: `${Math.round(s.used * 100)}%` }}
          />
        </div>
      )}
      <p className={cn('mt-3 max-w-2xl', bad ? '' : 'text-white/85')}>{line}</p>
      {compact && (
        <Link
          href="/partner/dashboard/plan"
          className={cn(
            'mt-4 inline-flex h-11 items-center rounded-full px-5 text-sm font-bold',
            bad ? 'bg-danger text-white' : 'bg-white text-primary-deep'
          )}
        >
          {s.state === 'TRIAL' ? 'See plans' : 'Plan & billing'}
        </Link>
      )}
    </div>
  );
}
