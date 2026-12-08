'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Toggle from '@/components/ui/Toggle';
import { setOwnerServesAction } from '@/server/queue-actions';

export default function OwnerServesToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="mt-6 rounded-2xl border border-border bg-card px-5 py-4">
      <Toggle
        checked={on}
        disabled={pending}
        label="I also serve customers"
        description="Puts you on the board as a stylist, so walk-ins can be assigned to you."
        onChange={(v) => {
          setOn(v);
          start(async () => {
            await setOwnerServesAction(v);
            router.refresh();
          });
        }}
      />
    </div>
  );
}
