'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState, useTransition } from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import type { PartnerNavItem } from '@/config/navigation';
import PartnerNav from './PartnerNav';
import { switchSalon } from './shell-actions';

interface Salon {
  salonId: string;
  salonName: string;
}

interface Props {
  nav: PartnerNavItem[];
  footer: PartnerNavItem[];
  ready: string[];
  salon: Salon;
  salons: Salon[];
  userName: string;
  userPhone: string;
  viewOnly: boolean;
  /** Trial countdown or plan, shown in the top bar. */
  plan?: { text: string; tone: 'ok' | 'warn' | 'bad' };
  /** Pages not in the salon’s plan (Pro badge in the sidebar). */
  locked?: string[];
  children: React.ReactNode;
}

const COLLAPSE_KEY = 'sw_sidebar_collapsed';

export default function DashboardShell({
  nav,
  footer,
  ready,
  salon,
  salons,
  userName,
  userPhone,
  viewOnly,
  plan,
  locked = [],
  children,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = usePathname();

  useEffect(() => setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1'), []);
  useEffect(() => setMobileOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const sidebar = (rail: boolean, onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 items-center border-b border-border',
          rail ? 'justify-center' : 'px-5'
        )}
      >
        <Link href="/partner/dashboard" aria-label="Sanwaro home">
          {rail ? (
            <Image src="/assets/brand/mark-terracotta.png" alt="Sanwaro" width={32} height={32} />
          ) : (
            <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={116} height={33} />
          )}
        </Link>
      </div>
      <div className={cn('flex-1 overflow-y-auto py-4', rail ? 'px-2' : 'px-3')}>
        <PartnerNav
          items={nav}
          ready={ready}
          locked={locked}
          collapsed={rail}
          onNavigate={onNavigate}
        />
      </div>
      <div className={cn('border-t border-border py-3', rail ? 'px-2' : 'px-3')}>
        <PartnerNav items={footer} ready={ready} collapsed={rail} onNavigate={onNavigate} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen flex-shrink-0 border-r border-border bg-card transition-[width] duration-200 lg:block',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        {sidebar(collapsed)}
      </aside>

      {/* Phone / tablet drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setMobileOpen(false)}
            data-overlay-scrim
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-card shadow-xl">
            {sidebar(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur md:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            aria-label="Open menu"
          >
            <Icon name="Bars3Icon" size={22} />
          </button>
          <button
            type="button"
            onClick={toggle}
            className="hidden rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground lg:block"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon name={collapsed ? 'ChevronDoubleRightIcon' : 'ChevronDoubleLeftIcon'} size={20} />
          </button>

          <SalonSwitcher salon={salon} salons={salons} disabled={viewOnly} />

          <div className="ml-auto flex items-center gap-1 md:gap-2">
            {plan && (
              <Link
                href="/partner/dashboard/plan"
                className={cn(
                  'inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold md:text-sm',
                  plan.tone === 'ok' && 'bg-success-soft text-success-foreground',
                  plan.tone === 'warn' && 'bg-warning-soft text-warning-foreground',
                  plan.tone === 'bad' && 'bg-danger-soft text-danger-foreground'
                )}
                title="Plan & billing"
              >
                <Icon
                  name={plan.tone === 'bad' ? 'ExclamationTriangleIcon' : 'SparklesIcon'}
                  size={16}
                />
                {plan.text}
              </Link>
            )}
            <span
              className="relative rounded-lg p-2 text-muted-foreground"
              title="Notifications · coming soon"
              aria-label="Notifications (coming soon)"
            >
              <Icon name="BellIcon" size={22} />
            </span>
            <UserMenu name={userName} phone={userPhone} viewOnly={viewOnly} />
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}

function useClickAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

function SalonSwitcher({
  salon,
  salons,
  disabled,
}: {
  salon: Salon;
  salons: Salon[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const ref = useClickAway(open, () => setOpen(false));
  const many = salons.length > 1 && !disabled;

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        disabled={!many || pending}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex min-w-0 max-w-[60vw] items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2 text-left md:max-w-xs',
          many && 'hover:border-primary'
        )}
      >
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-dark">
          <Icon name="BuildingStorefrontIcon" size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-foreground">
            {pending ? 'Switching…' : salon.salonName}
          </span>
        </span>
        {many && <Icon name="ChevronUpDownIcon" size={16} className="text-muted-foreground" />}
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-card py-1.5 shadow-xl"
        >
          <li className="px-4 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Your salons
          </li>
          {salons.map((s) => (
            <li key={s.salonId}>
              <button
                type="button"
                role="option"
                aria-selected={s.salonId === salon.salonId}
                onClick={() => {
                  setOpen(false);
                  if (s.salonId !== salon.salonId) start(() => switchSalon(s.salonId));
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted"
              >
                <span className="flex-1 truncate font-semibold text-foreground">{s.salonName}</span>
                {s.salonId === salon.salonId && (
                  <Icon name="CheckIcon" size={16} className="text-primary" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UserMenu({ name, phone, viewOnly }: { name: string; phone: string; viewOnly: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useClickAway(open, () => setOpen(false));
  const initial = (name || phone || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-xl p-1 pr-2 hover:bg-muted"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">
          {initial}
        </span>
        <span className="hidden text-left md:block">
          <span className="block max-w-[160px] truncate text-sm font-bold text-foreground">
            {name || phone}
          </span>
          <span className="block text-xs text-muted-foreground">
            {viewOnly ? 'Viewing as admin' : 'Owner'}
          </span>
        </span>
        <Icon name="ChevronDownIcon" size={14} className="hidden text-muted-foreground md:block" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-card py-1.5 shadow-xl"
        >
          <div className="border-b border-border px-4 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-bold text-foreground">{name || 'Owner'}</p>
            <p className="truncate text-xs text-muted-foreground">{phone}</p>
          </div>
          <Link
            href="/partner/dashboard/settings"
            role="menuitem"
            className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted"
            onClick={() => setOpen(false)}
          >
            <Icon name="Cog6ToothIcon" size={18} /> Account settings
          </Link>
          <form action="/logout" method="post">
            <button
              role="menuitem"
              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-danger-foreground hover:bg-danger-soft"
            >
              <Icon name="ArrowRightOnRectangleIcon" size={18} /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
