'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Field';

type Result = { ok: true } | { ok: false; error: string };

/**
 * Suspend / reactivate with a required reason, confirmed in a dialog.
 * Used for both salons and accounts.
 */
export default function SuspendButton({
  suspended,
  what,
  consequence,
  placeholder,
  onConfirm,
}: {
  suspended: boolean;
  /** e.g. "Test Hair Studio" */
  what: string;
  consequence: string;
  placeholder: string;
  onConfirm: (suspend: boolean, reason: string) => Promise<Result>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const suspend = !suspended;

  return (
    <>
      <Button
        variant={suspend ? 'danger' : 'primary'}
        icon={suspend ? 'NoSymbolIcon' : 'ArrowPathIcon'}
        onClick={() => {
          setOpen(true);
          setError(null);
          setReason('');
        }}
      >
        {suspend ? 'Suspend' : 'Reactivate'}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={suspend ? `Suspend ${what}?` : `Reactivate ${what}?`}
        description={consequence}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={suspend ? 'danger' : 'primary'}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await onConfirm(suspend, reason);
                  if (!res.ok) return setError(res.error);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? 'Saving…' : suspend ? 'Suspend' : 'Reactivate'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Textarea
            label={suspend ? 'Reason' : 'Note'}
            hint={
              suspend
                ? 'Kept in the audit log. Owners see it for salons.'
                : 'Kept in the audit log.'
            }
            placeholder={placeholder}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[96px]"
            required
            autoFocus
          />
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
            >
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
