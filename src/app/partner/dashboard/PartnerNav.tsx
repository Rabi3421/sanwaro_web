'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

interface Group {
  id: string;
  label?: string;
  items: { label: string; href: string; icon: string; ready: boolean }[];
}

export default function PartnerNav({ groups }: { groups: Group[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:gap-4 md:overflow-y-auto md:pb-4">
      {groups.map((g) => (
        <div key={g.id} className="flex gap-1 md:flex-col">
          {g.label && (
            <p className="hidden px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground md:block">
              {g.label}
            </p>
          )}
          {g.items.map((i) => {
            const active =
              i.href === '/partner/dashboard' ? path === i.href : path.startsWith(i.href);
            const cls = cn(
              'flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
              active
                ? 'bg-primary-soft text-primary-dark'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            );
            return i.ready ? (
              <Link key={i.href} href={i.href} className={cls}>
                <Icon name={i.icon} size={18} />
                {i.label}
              </Link>
            ) : (
              <span
                key={i.href}
                className={cn(
                  cls,
                  'cursor-default opacity-50 hover:bg-transparent hover:text-muted-foreground'
                )}
                title="Coming soon"
              >
                <Icon name={i.icon} size={18} />
                {i.label}
                <span className="ml-auto rounded bg-muted px-1.5 text-[10px] uppercase">Soon</span>
              </span>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
