import React from 'react';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/datetime';
import { AUTOMATIONS, MESSAGE_STATUS } from '@/lib/whatsapp';
import type { WaMessageRow } from '@/server/wa';

const kindLabel = (k: string) =>
  k === 'CAMPAIGN' ? 'Campaign' : (AUTOMATIONS.find((a) => a.key === k)?.label ?? k);

/** The last messages, newest first, with what the client saw and where it got to. */
export default function MessageLog({ rows }: { rows: WaMessageRow[] }) {
  if (!rows.length)
    return <p className="px-5 py-8 text-center text-sm text-muted-foreground">No messages yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((m) => {
        const s = MESSAGE_STATUS[m.status];
        return (
          <li
            key={m.id}
            className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-start sm:gap-4"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {m.client ?? m.phone}
                <span className="ml-2 font-normal text-muted-foreground">
                  {m.campaign ?? kindLabel(m.kind)}
                </span>
              </p>
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{m.body}</p>
              {m.error && (
                <p className="mt-0.5 text-xs font-medium text-danger-foreground">{m.error}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
              <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', s.tone)}>
                {s.label}
              </span>
              <span className="text-xs text-muted-foreground">{formatDateTime(m.createdAt)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
