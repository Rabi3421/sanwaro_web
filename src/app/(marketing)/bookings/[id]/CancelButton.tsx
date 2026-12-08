'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { cancelBookingAction } from '../actions';

export default function CancelButton({ id, when }: { id: string; when: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <Button variant="ghost" icon="XMarkIcon" onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title="Cancel this booking?"
        description={`Your time on ${when} is given to someone else. The salon is told straight away.`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await cancelBookingAction(id);
                  if (!res.ok) return setError(res.error);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? 'Cancelling…' : 'Cancel booking'}
            </Button>
          </div>
        }
      >
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
