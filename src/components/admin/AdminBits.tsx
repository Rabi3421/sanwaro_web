import React from 'react';
import Link from 'next/link';
import { Input } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/datetime';
import { describeAction } from '@/app/admin/audit/describe';

/** Filter chips with counts; plain links so they work without JavaScript. */
export function FilterChips({
  items,
  active,
}: {
  items: { key: string; label: string; count: number; href: string }[];
  active: string;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
            t.key === active
              ? 'border-primary bg-primary-soft text-primary-dark'
              : 'border-border bg-card text-muted-foreground hover:text-foreground'
          )}
        >
          {t.label}
          <span
            className={cn(
              'rounded-full px-2 text-xs',
              t.key === active ? 'bg-primary text-white' : 'bg-muted'
            )}
          >
            {t.count}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function SearchForm({
  action,
  q,
  placeholder,
  keep = {},
}: {
  action: string;
  q: string;
  placeholder: string;
  keep?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} className="flex flex-wrap gap-3">
      {Object.entries(keep).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null
      )}
      <Input
        type="text"
        inputMode="search"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        label="Search"
        hideLabel
        icon="MagnifyingGlassIcon"
        containerClassName="min-w-[240px] flex-1"
      />
      <button className="h-12 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
        Search
      </button>
    </form>
  );
}

export function ActivityList({
  rows,
}: {
  rows: {
    id: number;
    action: string;
    createdAt: Date;
    actor: string | null;
    meta: Record<string, unknown>;
  }[];
}) {
  if (rows.length === 0) return <p className="py-3 text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.id} className="flex items-start justify-between gap-4 py-3 text-sm">
          <span className="text-foreground">
            <span className="font-semibold">{r.actor ?? 'Someone'}</span> {describeAction(r.action)}
            {typeof r.meta?.reason === 'string' && (
              <span className="block text-muted-foreground">“{r.meta.reason}”</span>
            )}
          </span>
          <span className="whitespace-nowrap text-muted-foreground">{timeAgo(r.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-semibold text-foreground">{children ?? '—'}</dd>
    </>
  );
}
