'use client';

import React, { useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import SuspendButton from '@/components/admin/SuspendButton';
import { setSalonSuspendedAction, startViewAsAction } from '../../actions';

export default function SalonActions({
  id,
  name,
  suspended,
}: {
  id: string;
  name: string;
  suspended: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon="EyeIcon"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await startViewAsAction(id);
              if (res && !res.ok) setError(res.error);
            })
          }
        >
          {pending ? 'Opening…' : 'View as owner'}
        </Button>
        <SuspendButton
          suspended={suspended}
          what={name}
          consequence={
            suspended
              ? 'The team can sign in and take walk-ins again, and customers can find the salon. The owner is told by SMS and email.'
              : 'Owner, reception and stylists are locked out of the dashboard, queue and billing, and customers can’t find the salon. Bills and receipts are kept. The owner is told by SMS and email.'
          }
          placeholder={
            suspended
              ? 'e.g. “Documents verified on call”'
              : 'e.g. “Shop closed permanently, confirmed by phone”'
          }
          onConfirm={(s, r) => setSalonSuspendedAction(id, s, r)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        View as owner opens their dashboard for one hour, view only. Changes are blocked.
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {error}
        </p>
      )}
    </div>
  );
}
