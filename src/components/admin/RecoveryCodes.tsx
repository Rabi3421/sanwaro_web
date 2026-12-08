'use client';

import React, { useState } from 'react';
import Icon from '@/components/ui/AppIcon';

/** Shows new recovery codes once, with copy and download. */
export default function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = `Sanwaro admin recovery codes\nEach code works once.\n\n${codes.join('\n')}\n`;
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="font-bold text-foreground">Save your recovery codes</p>
      <p className="mt-1 text-sm text-muted-foreground">
        If you lose your phone, each code lets you sign in once. Keep them somewhere safe. They
        won’t be shown again.
      </p>
      <ul
        data-testid="recovery-codes"
        className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl bg-muted px-4 py-3 font-mono text-sm font-semibold text-foreground"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="mt-3 flex gap-4 text-sm font-semibold">
        <button
          type="button"
          className="flex items-center gap-1.5 text-primary hover:text-primary-dark"
          onClick={async () => {
            await navigator.clipboard?.writeText(text);
            setCopied(true);
          }}
        >
          <Icon name={copied ? 'CheckIcon' : 'ClipboardDocumentIcon'} size={16} />
          {copied ? 'Copied' : 'Copy'}
        </button>
        <a
          className="flex items-center gap-1.5 text-primary hover:text-primary-dark"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="sanwaro-recovery-codes.txt"
        >
          <Icon name="ArrowDownTrayIcon" size={16} />
          Download
        </a>
      </div>
    </div>
  );
}
