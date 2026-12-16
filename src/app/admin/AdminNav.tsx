'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

const items = [
  { href: '/admin', label: 'Overview', icon: 'Squares2X2Icon', superOnly: true },
  {
    href: '/admin/applications',
    label: 'Salon applications',
    icon: 'InboxStackIcon',
    superOnly: false,
  },
  { href: '/admin/salons', label: 'Salons', icon: 'BuildingStorefrontIcon', superOnly: true },
  { href: '/admin/plans', label: 'Plans & payments', icon: 'BanknotesIcon', superOnly: true },
  { href: '/admin/users', label: 'Accounts', icon: 'UsersIcon', superOnly: true },
  { href: '/admin/emails', label: 'Emails', icon: 'EnvelopeIcon', superOnly: true },
  { href: '/admin/audit', label: 'Audit log', icon: 'ClipboardDocumentListIcon', superOnly: true },
  { href: '/admin/security', label: 'Security', icon: 'LockClosedIcon', superOnly: false },
];

export default function AdminNav({ isSuper, pending = 0 }: { isSuper: boolean; pending?: number }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
      {items
        .filter((i) => isSuper || !i.superOnly)
        .map((i) => {
          const active = i.href === '/admin' ? path === '/admin' : path.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              className={cn(
                'flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                active
                  ? 'bg-primary-soft text-primary-dark'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon name={i.icon} size={18} />
              {i.label}
              {i.href === '/admin/applications' && pending > 0 && (
                <span
                  className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-white"
                  aria-label={`${pending} waiting`}
                >
                  {pending}
                </span>
              )}
            </Link>
          );
        })}
    </nav>
  );
}
