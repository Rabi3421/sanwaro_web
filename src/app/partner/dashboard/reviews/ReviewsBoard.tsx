'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import StarRating from '@/components/ui/StarRating';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/datetime';
import type { OwnerReview, ReviewFilter, ReviewSummary } from '@/server/reviews';
import { replyAction } from './actions';

const FILTERS: { value: ReviewFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unreplied', label: 'Needs a reply' },
  { value: 'low', label: '1–3 stars' },
  { value: 'high', label: '4–5 stars' },
];

/** Starting points for a reply; the owner edits before saving. */
function templates(r: OwnerReview, salonName: string) {
  const first = r.customerName === 'A client' ? '' : ` ${r.customerName.split(' ')[0]}`;
  if (r.rating >= 4)
    return [
      `Thank you${first}! We’re so glad you liked it. See you again soon at ${salonName}.`,
      `Thanks for the lovely review${first}! It means a lot to our team.`,
    ];
  return [
    `Sorry${first}, this isn’t the experience we want for you. Please call us so we can put it right.`,
    `Thank you for telling us${first}. We’ve shared this with the team and will do better on your next visit.`,
  ];
}

export default function ReviewsBoard({
  summary: s,
  reviews,
  filter,
  salonName,
  salonSlug,
  readOnly,
}: {
  summary: ReviewSummary;
  reviews: OwnerReview[];
  filter: ReviewFilter;
  salonName: string;
  salonSlug: string;
  readOnly: boolean;
}) {
  const max = Math.max(1, ...Object.values(s.stars));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="StarIcon" size={22} />
            </span>
            Reviews
          </h1>
          <p className="mt-1 text-muted-foreground">
            Clients rate their visit from the receipt link you send after billing. Reviews and your
            replies show on your Sanwaro page.
          </p>
        </div>
        <Link
          href={`/s/${salonSlug}#reviews`}
          target="_blank"
          className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-bold text-foreground hover:bg-muted"
        >
          <Icon name="ArrowTopRightOnSquareIcon" size={16} /> See your page
        </Link>
      </div>

      {s.count === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon="StarIcon"
            title="No reviews yet"
            description="After a bill, tap “Send on WhatsApp” at the POS. The receipt it sends has a “Rate your visit” box, so happy clients can leave a review in a few seconds."
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-[280px,minmax(0,1fr),minmax(0,1fr)]">
            <Card className="flex flex-col items-center justify-center text-center">
              <p className="font-display text-5xl font-semibold tabular-nums text-foreground">
                {s.avg.toFixed(1)}
              </p>
              <StarRating value={s.avg} size={20} className="mt-2" />
              <p className="mt-2 text-sm text-muted-foreground">
                {s.count.toLocaleString('en-IN')} review{s.count === 1 ? '' : 's'} · {s.last30} in
                30 days
              </p>
            </Card>
            <Card>
              <h2 className="text-sm font-bold text-foreground">Ratings</h2>
              <ul className="mt-3 space-y-1.5">
                {([5, 4, 3, 2, 1] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2 text-sm">
                    <span className="w-6 tabular-nums text-muted-foreground">{k}★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          k >= 4 ? 'bg-success' : k === 3 ? 'bg-warning' : 'bg-danger'
                        )}
                        style={{ width: `${(s.stars[k] * 100) / max}%` }}
                      />
                    </span>
                    <span className="w-8 text-right tabular-nums text-muted-foreground">
                      {s.stars[k]}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                You replied to {s.replyRate}%{s.unreplied > 0 && ` · ${s.unreplied} waiting`}
              </p>
            </Card>
            <Card>
              <h2 className="text-sm font-bold text-foreground">By stylist</h2>
              {s.byStylist.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Shows once reviewed bills name a stylist.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {s.byStylist.map((x) => (
                    <li key={x.name} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-foreground">{x.name}</span>
                      <span className="flex items-center gap-2">
                        <StarRating value={x.avg} size={12} />
                        <span className="tabular-nums text-muted-foreground">
                          {x.avg.toFixed(1)} ({x.count})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <nav className="mt-6 flex flex-wrap gap-2" aria-label="Filter reviews">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={f.value === 'all' ? '?' : `?show=${f.value}`}
                aria-current={filter === f.value ? 'true' : undefined}
                className={cn(
                  'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                  filter === f.value
                    ? 'border-primary bg-primary-soft text-primary-dark'
                    : 'border-border bg-card text-foreground hover:border-primary'
                )}
              >
                {f.label}
                {f.value === 'unreplied' && s.unreplied > 0 && (
                  <span className="ml-1.5 rounded-full bg-warning-soft px-1.5 text-xs text-warning-foreground">
                    {s.unreplied}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <ul className="mt-4 space-y-3">
            {reviews.map((r) => (
              <ReviewCard key={r.id} r={r} salonName={salonName} readOnly={readOnly} />
            ))}
            {reviews.length === 0 && (
              <li className="rounded-2xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
                Nothing here.
              </li>
            )}
          </ul>
        </>
      )}
    </>
  );
}

function ReviewCard({
  r,
  salonName,
  readOnly,
}: {
  r: OwnerReview;
  salonName: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply ?? '');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const save = (value: string) =>
    start(async () => {
      setError('');
      const res = await replyAction(r.id, value);
      if (!res.ok) return setError(res.error);
      setEditing(false);
      router.refresh();
    });

  return (
    <li>
      <Card className={cn(!r.reply && 'border-warning/40')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <StarRating value={r.rating} size={16} />
              {!r.reply && (
                <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning-foreground">
                  Needs a reply
                </span>
              )}
            </div>
            <p className="mt-1 text-sm">
              {r.customerId ? (
                <Link
                  href={`/partner/dashboard/customers?id=${r.customerId}`}
                  className="font-semibold text-foreground hover:text-primary"
                >
                  {r.customerName}
                </Link>
              ) : (
                <span className="font-semibold text-foreground">{r.customerName}</span>
              )}
              <span className="text-muted-foreground">
                {' '}
                · {timeAgo(r.createdAt)} · bill #{r.billNo}
                {r.stylist && ` · ${r.stylist}`}
              </span>
            </p>
            {r.items.length > 0 && (
              <p className="text-xs text-muted-foreground">{r.items.join(', ')}</p>
            )}
          </div>
        </div>
        {r.body ? (
          <p className="mt-3 whitespace-pre-line text-foreground">{r.body}</p>
        ) : (
          <p className="mt-3 text-sm italic text-muted-foreground">Rated without a comment.</p>
        )}

        {r.reply && !editing && (
          <div className="mt-4 rounded-xl border-l-4 border-primary bg-primary-soft/40 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-dark">
              Your reply · {timeAgo(r.repliedAt)}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground">{r.reply}</p>
            {!readOnly && (
              <div className="mt-2 flex gap-3 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setText(r.reply ?? '');
                    setEditing(true);
                  }}
                  className="text-primary hover:text-primary-dark"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => confirm('Remove your reply?') && save('')}
                  className="text-muted-foreground hover:text-danger-foreground"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        )}

        {!readOnly && (!r.reply || editing) && (
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) save(text);
            }}
          >
            {!text && (
              <div className="mb-2 flex flex-wrap gap-2">
                {templates(r, salonName).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setText(t)}
                    className="rounded-full border border-dashed border-border px-3 py-1 text-left text-xs text-muted-foreground hover:border-primary hover:text-foreground"
                  >
                    {t.length > 60 ? `${t.slice(0, 60)}…` : t}
                  </button>
                ))}
              </div>
            )}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 1000))}
              placeholder="Write a reply. It shows under the review on your page."
              aria-label="Reply"
              rows={3}
              className="w-full rounded-xl border border-input bg-card px-4 py-3 text-sm focus:border-primary focus:outline-none"
            />
            {error && <p className="mt-1 text-xs font-medium text-danger-foreground">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              {editing && (
                <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
              <Button size="sm" type="submit" disabled={pending || !text.trim()}>
                {pending ? 'Saving…' : r.reply ? 'Save reply' : 'Reply'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </li>
  );
}
