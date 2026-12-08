import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { monthKey, monthLabel, shiftMonth } from '@/lib/pay';

/** ‹ December 2026 › — months are links, so the page stays a plain server page. */
export default function MonthSwitcher({ month, basePath }: { month: string; basePath: string }) {
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const hasNext = next <= monthKey();
  const btn =
    'flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary';
  return (
    <div className="flex items-center gap-2">
      <Link href={`${basePath}?month=${prev}`} aria-label="Previous month" className={btn}>
        <Icon name="ChevronLeftIcon" size={16} />
      </Link>
      <span className="min-w-[140px] text-center font-bold text-foreground">
        {monthLabel(month)}
      </span>
      {hasNext ? (
        <Link href={`${basePath}?month=${next}`} aria-label="Next month" className={btn}>
          <Icon name="ChevronRightIcon" size={16} />
        </Link>
      ) : (
        <span aria-hidden="true" className={`${btn} pointer-events-none opacity-40`}>
          <Icon name="ChevronRightIcon" size={16} />
        </span>
      )}
    </div>
  );
}
