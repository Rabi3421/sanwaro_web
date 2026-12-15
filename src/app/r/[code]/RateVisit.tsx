'use client';

import React, { useState, useTransition } from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { rateVisitAction } from './actions';

const WORDS = ['', 'Poor', 'Could be better', 'Okay', 'Good', 'Loved it'];

/** "Rate your visit" on the receipt: stars and a comment, changeable later. */
export default function RateVisit({
  code,
  salonName,
  rating: savedRating,
  body: savedBody,
  reply,
}: {
  code: string;
  salonName: string;
  rating: number | null;
  body: string | null;
  reply: string | null;
}) {
  const [editing, setEditing] = useState(savedRating === null);
  const [rating, setRating] = useState(savedRating ?? 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(savedBody ?? '');
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState(false);
  const [pending, start] = useTransition();
  const shown = hover || rating;

  if (!editing)
    return (
      <div className="rounded-2xl border border-border bg-card p-5 text-left">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-foreground">
            {thanks ? 'Thank you for your review!' : 'Your review'}
          </p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-sm font-semibold text-primary hover:text-primary-dark"
          >
            Change
          </button>
        </div>
        <p className="mt-1 text-lg text-warning" aria-label={`${rating} out of 5`}>
          {'★'.repeat(rating)}
          <span className="text-muted">{'★'.repeat(5 - rating)}</span>
        </p>
        {body && <p className="mt-1 whitespace-pre-line text-sm text-foreground">{body}</p>}
        {reply && (
          <div className="mt-3 rounded-xl border-l-4 border-primary bg-primary-soft/40 px-3 py-2 text-sm">
            <p className="text-xs font-bold text-primary-dark">Reply from {salonName}</p>
            <p className="mt-0.5 whitespace-pre-line text-foreground">{reply}</p>
          </div>
        )}
      </div>
    );

  return (
    <form
      className="rounded-2xl border border-border bg-card p-5 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) return setError('Tap a star to rate your visit.');
        setError('');
        start(async () => {
          const res = await rateVisitAction(code, rating, body);
          if (!res.ok) return setError(res.error);
          setThanks(true);
          setEditing(false);
        });
      }}
    >
      <p className="font-bold text-foreground">How was your visit to {salonName}?</p>
      <div className="mt-3 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setRating(k)}
            onMouseEnter={() => setHover(k)}
            aria-label={`${k} star${k === 1 ? '' : 's'}`}
            aria-pressed={rating === k}
            className={cn(
              'text-4xl leading-none transition-transform hover:scale-110',
              k <= shown ? 'text-warning' : 'text-muted'
            )}
          >
            ★
          </button>
        ))}
        <span className="ml-2 text-sm font-semibold text-muted-foreground">{WORDS[shown]}</span>
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value.slice(0, 1000))}
        rows={3}
        placeholder="Tell others what you liked, or what could be better (optional)"
        aria-label="Your review"
        className="mt-3 w-full rounded-xl border border-input bg-background px-4 py-3 text-sm focus:border-primary focus:outline-none"
      />
      <p className="mt-1 text-xs text-muted-foreground">
        Shown on the salon’s Sanwaro page with your first name.
      </p>
      {error && (
        <p className="mt-2 text-sm font-medium text-danger-foreground" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground hover:bg-primary-dark disabled:opacity-50"
      >
        <Icon name="StarIcon" size={16} />
        {pending ? 'Sending…' : savedRating ? 'Update review' : 'Send review'}
      </button>
    </form>
  );
}
