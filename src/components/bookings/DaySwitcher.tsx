import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { Input } from '@/components/ui/Field';

export function shiftDay(date: string, by: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export function dayTitle(date: string, today: string) {
  const label = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
  if (date === today) return `Today · ${label}`;
  if (date === shiftDay(today, -1)) return `Yesterday · ${label}`;
  if (date === shiftDay(today, 1)) return `Tomorrow · ${label}`;
  return label;
}

/** ‹ date › plus a date box. Plain links and a GET form, so it works without JavaScript. */
export default function DaySwitcher({
  date,
  today,
  basePath,
  keep = {},
}: {
  date: string;
  today: string;
  basePath: string;
  keep?: Record<string, string | undefined>;
}) {
  const href = (d: string) => {
    const p = new URLSearchParams();
    if (d !== today) p.set('date', d);
    for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
    const s = p.toString();
    return `${basePath}${s ? `?${s}` : ''}`;
  };
  const btn =
    'flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={href(shiftDay(date, -1))} aria-label="Previous day" className={btn}>
        <Icon name="ChevronLeftIcon" size={16} />
      </Link>
      <form action={basePath} className="flex items-center gap-2">
        {Object.entries(keep).map(([k, v]) =>
          v ? <input key={k} type="hidden" name={k} value={v} /> : null
        )}
        <Input
          type="date"
          name="date"
          defaultValue={date}
          label="Pick a date"
          hideLabel
          className="h-10 w-[170px]"
        />
        <button className="h-10 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground hover:border-primary">
          Go
        </button>
      </form>
      <Link href={href(shiftDay(date, 1))} aria-label="Next day" className={btn}>
        <Icon name="ChevronRightIcon" size={16} />
      </Link>
      {date !== today && (
        <Link href={href(today)} className="ml-1 text-sm font-semibold text-primary">
          Today
        </Link>
      )}
    </div>
  );
}
