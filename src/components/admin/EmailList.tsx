import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/datetime';
import type { EmailRow } from '@/server/email-admin';

const STATUS: Record<EmailRow['status'], { label: string; tone: string }> = {
  SENT: { label: 'Sent', tone: 'bg-success-soft text-success-foreground' },
  FAILED: { label: 'Failed', tone: 'bg-danger-soft text-danger-foreground' },
  LOGGED: { label: 'Not sent (dev)', tone: 'bg-muted text-muted-foreground' },
};

/** Emails with their delivery status; each opens its preview on the Emails page. */
export default function EmailList({
  rows,
  showTo = true,
  canOpen = false,
}: {
  rows: EmailRow[];
  showTo?: boolean;
  canOpen?: boolean;
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No emails yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((e) => {
        const s = STATUS[e.status];
        const body = (
          <>
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm font-semibold text-foreground">{e.subject}</p>
              <span
                className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold', s.tone)}
              >
                {s.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {showTo && <>{e.to} · </>}
              {formatDateTime(e.createdAt)}
            </p>
            {e.error && <p className="mt-1 text-xs text-danger-foreground">{e.error}</p>}
          </>
        );
        return (
          <li key={e.id} className="py-3">
            {canOpen ? (
              <Link href={`/admin/emails?id=${e.id}`} className="block hover:opacity-80">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
