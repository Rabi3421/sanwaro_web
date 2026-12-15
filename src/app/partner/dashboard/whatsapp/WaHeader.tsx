import React from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { inboxCounts } from '@/server/inbox';

const TABS = [
  { href: '/partner/dashboard/whatsapp', label: 'Overview' },
  { href: '/partner/dashboard/whatsapp/inbox', label: 'Inbox' },
  { href: '/partner/dashboard/whatsapp/campaigns', label: 'Campaigns' },
  { href: '/partner/dashboard/whatsapp/templates', label: 'Templates' },
  { href: '/partner/dashboard/whatsapp/automations', label: 'Automatic messages' },
];

/** Title, a line about the page, the live/test badge and the WhatsApp tabs. */
export default async function WaHeader({
  salonId,
  active,
  text,
  live,
  action,
}: {
  salonId: string;
  active: string;
  text: string;
  live: boolean;
  action?: React.ReactNode;
}) {
  const { unread } = await inboxCounts(salonId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="flex flex-wrap items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="ChatBubbleOvalLeftEllipsisIcon" size={22} />
            </span>
            WhatsApp
            <span
              className={cn(
                'rounded-full px-2.5 py-1 font-sans text-xs font-bold',
                live
                  ? 'bg-success-soft text-success-foreground'
                  : 'bg-warning-soft text-warning-foreground'
              )}
              title={
                live
                  ? 'Messages go out from Sanwaro’s WhatsApp business number.'
                  : 'WhatsApp isn’t connected on this server yet: messages are logged, not sent.'
              }
            >
              {live ? 'Live' : 'Test mode'}
            </span>
          </h1>
          <p className="mt-1 text-muted-foreground">{text}</p>
        </div>
        {action}
      </div>
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-border" aria-label="WhatsApp">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.href === active ? 'page' : undefined}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
              t.href === active
                ? 'border-primary text-primary-dark'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
            {t.label === 'Inbox' && unread > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-bold text-white">
                {unread}
              </span>
            )}
          </Link>
        ))}
      </nav>
    </>
  );
}
