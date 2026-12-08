'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import SuspendButton from '@/components/admin/SuspendButton';
import {
  resetTwoStepAction,
  setExecutiveAction,
  setUserSuspendedAction,
  signOutEverywhereAction,
} from '../../actions';

type Result = { ok: true } | { ok: false; error: string };
type Confirm = {
  title: string;
  body: string;
  label: string;
  danger?: boolean;
  run: () => Promise<Result>;
};

export default function UserActions({
  id,
  name,
  suspended,
  platformRole,
  totpEnabled,
  sessions,
  isOwner,
  isSelf,
}: {
  id: string;
  name: string;
  suspended: boolean;
  platformRole: 'USER' | 'EXECUTIVE' | 'SUPER_ADMIN';
  totpEnabled: boolean;
  sessions: number;
  isOwner: boolean;
  isSelf: boolean;
}) {
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (isSelf || platformRole === 'SUPER_ADMIN') {
    return (
      <p className="max-w-xs text-sm text-muted-foreground">
        {isSelf
          ? 'This is your account. Use Security in the menu for two-step sign-in.'
          : 'Super admin accounts are managed from the command line.'}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <SuspendButton
          suspended={suspended}
          what={name}
          consequence={
            suspended
              ? 'They can sign in again with their mobile number.'
              : `They are signed out everywhere and can’t sign in.${isOwner ? ' Their salon keeps running for the rest of the team; suspend the salon too if needed.' : ''}`
          }
          placeholder={
            suspended
              ? 'e.g. “Confirmed identity on call”'
              : 'e.g. “Fake bookings reported by 3 salons”'
          }
          onConfirm={(s, r) => setUserSuspendedAction(id, s, r)}
        />
        {!suspended && (
          <Button
            variant="secondary"
            icon={platformRole === 'EXECUTIVE' ? 'ShieldExclamationIcon' : 'ShieldCheckIcon'}
            onClick={() =>
              setConfirm(
                platformRole === 'EXECUTIVE'
                  ? {
                      title: `Remove executive access from ${name}?`,
                      body: 'They will no longer be able to review salon applications. They are signed out everywhere.',
                      label: 'Remove access',
                      danger: true,
                      run: () => setExecutiveAction(id, false),
                    }
                  : {
                      title: `Make ${name} an executive?`,
                      body: 'Executives review and approve salon applications. They must set up two-step sign-in the first time they open the admin area.',
                      label: 'Make executive',
                      run: () => setExecutiveAction(id, true),
                    }
              )
            }
          >
            {platformRole === 'EXECUTIVE' ? 'Remove executive access' : 'Make executive'}
          </Button>
        )}
        {sessions > 0 && (
          <Button
            variant="ghost"
            icon="ArrowRightStartOnRectangleIcon"
            onClick={() =>
              setConfirm({
                title: `Sign ${name} out everywhere?`,
                body: `Ends ${sessions} active session${sessions === 1 ? '' : 's'}. They can sign in again straight away.`,
                label: 'Sign out everywhere',
                run: () => signOutEverywhereAction(id),
              })
            }
          >
            Sign out everywhere
          </Button>
        )}
        {totpEnabled && (
          <Button
            variant="ghost"
            icon="KeyIcon"
            onClick={() =>
              setConfirm({
                title: `Reset two-step sign-in for ${name}?`,
                body: 'Use this when they lost their phone and their recovery codes. Their app codes stop working and they set it up again on next sign-in.',
                label: 'Reset',
                danger: true,
                run: () => resetTwoStepAction(id),
              })
            }
          >
            Reset two-step
          </Button>
        )}
      </div>
      {done && (
        <p role="status" className="text-sm font-medium text-success-foreground">
          {done}
        </p>
      )}
      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        size="sm"
        title={confirm?.title ?? ''}
        description={confirm?.body}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant={confirm?.danger ? 'danger' : 'primary'}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await confirm!.run();
                  if (!res.ok) return setError(res.error);
                  setDone(`${confirm!.label}: done.`);
                  setConfirm(null);
                  router.refresh();
                })
              }
            >
              {pending ? 'Saving…' : confirm?.label}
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
    </div>
  );
}
