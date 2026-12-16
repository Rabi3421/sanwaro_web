'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import type { PartnerNavItem } from '@/config/navigation';

const HOME = '/partner/dashboard';

const isActive = (path: string, href: string) =>
  href === HOME ? path === href : path === href || path.startsWith(`${href}/`);

interface Props {
  items: PartnerNavItem[];
  ready: string[];
  /** Pages the salon’s plan doesn’t include: shown with a Pro badge. */
  locked?: string[];
  /** Icon-only rail (desktop). */
  collapsed?: boolean;
  onNavigate?: () => void;
}

export default function PartnerNav({
  items,
  ready,
  locked = [],
  collapsed = false,
  onNavigate,
}: Props) {
  const path = usePathname();
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <ul className="space-y-1">
      {items.map((item) => {
        if (!item.children) {
          return (
            <li key={item.href}>
              <NavRow
                href={item.href}
                label={item.label}
                icon={item.icon}
                active={isActive(path, item.href)}
                ready={ready.includes(item.href)}
                locked={locked.includes(item.href)}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            </li>
          );
        }

        const childActive = item.children.some((c) => isActive(path, c.href));
        const expanded = open[item.label] ?? childActive;
        // In the icon rail a group jumps straight to its first page.
        if (collapsed) {
          const first = item.children.find((c) => ready.includes(c.href)) ?? item.children[0];
          return (
            <li key={item.label}>
              <NavRow
                href={first.href}
                label={item.label}
                icon={item.icon}
                active={childActive}
                ready={ready.includes(first.href)}
                locked={locked.includes(first.href)}
                collapsed
                onNavigate={onNavigate}
              />
            </li>
          );
        }
        return (
          <li key={item.label}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen((o) => ({ ...o, [item.label]: !expanded }))}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                childActive
                  ? 'text-primary-dark'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon name={item.icon} size={20} />
              <span className="flex-1 text-left">{item.label}</span>
              <Icon
                name="ChevronDownIcon"
                size={16}
                className={cn('transition-transform', expanded && 'rotate-180')}
              />
            </button>
            {expanded && (
              <ul className="mb-1 ml-[22px] mt-0.5 space-y-0.5 border-l border-border pl-3">
                {item.children.map((c) => (
                  <li key={c.href}>
                    <NavRow
                      href={c.href}
                      label={c.label}
                      active={isActive(path, c.href)}
                      ready={ready.includes(c.href)}
                      locked={locked.includes(c.href)}
                      onNavigate={onNavigate}
                      sub
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function NavRow({
  href,
  label,
  icon,
  active,
  ready,
  locked = false,
  collapsed,
  sub,
  onNavigate,
}: {
  href: string;
  label: string;
  icon?: string;
  active: boolean;
  ready: boolean;
  locked?: boolean;
  collapsed?: boolean;
  sub?: boolean;
  onNavigate?: () => void;
}) {
  const cls = cn(
    'relative flex items-center gap-3 rounded-xl text-sm font-semibold transition-colors',
    sub ? 'px-3 py-2' : 'px-3 py-2.5',
    collapsed && 'justify-center px-0',
    active
      ? 'bg-primary-soft text-primary-dark'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  );
  const body = (
    <>
      {active && !sub && !collapsed && (
        <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-primary" />
      )}
      {icon && <Icon name={icon} size={20} />}
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && ready && locked && (
        <span className="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-dark">
          Pro
        </span>
      )}
      {!collapsed && !ready && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
          Soon
        </span>
      )}
    </>
  );
  if (!ready) {
    return (
      <span
        className={cn(cls, 'cursor-default opacity-55 hover:bg-transparent')}
        title={`${label} · coming soon`}
        aria-disabled="true"
      >
        {body}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className={cls}
      title={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
    >
      {body}
    </Link>
  );
}
