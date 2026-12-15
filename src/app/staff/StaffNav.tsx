'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

const TABS = [
  { href: '/staff', label: 'Today', icon: 'HomeIcon' },
  { href: '/staff/calendar', label: 'Calendar', icon: 'CalendarDaysIcon', desk: true },
  { href: '/staff/billing', label: 'Billing', icon: 'ShoppingBagIcon', desk: true },
  { href: '/staff/bookings', label: 'Bookings', icon: 'ListBulletIcon' },
  { href: '/staff/clients', label: 'Clients', icon: 'UsersIcon' },
  { href: '/staff/time-off', label: 'Time off', icon: 'SunIcon' },
  { href: '/staff/pay', label: 'My pay', icon: 'BanknotesIcon' },
  { href: '/staff/profile', label: 'Profile', icon: 'UserCircleIcon' },
];

export default function StaffNav({ frontDesk }: { frontDesk: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Staff" className="flex gap-1 overflow-x-auto">
      {TABS.filter((t) => frontDesk || !t.desk).map((t) => {
        const active = t.href === '/staff' ? path === '/staff' : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition-colors',
              active
                ? 'border-primary text-primary-dark'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon name={t.icon} size={16} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
