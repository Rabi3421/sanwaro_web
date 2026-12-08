'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { stopViewAsAction } from '@/app/admin/actions';

/** Shown on top of a salon's pages while a super admin is viewing them. */
export default function ViewAsBanner({ salonName, until }: { salonName: string; until: string }) {
  const blocked = useSearchParams().get('view_only') === '1';
  return (
    <div role="status" className="sticky top-0 z-40 bg-primary-deep text-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2.5 text-sm">
        <Icon name="EyeIcon" size={18} className="flex-shrink-0" />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">Viewing {salonName} as Sanwaro admin.</span>{' '}
          <span className="text-white/80">View only, changes are blocked. Ends at {until}.</span>
        </p>
        <form action={stopViewAsAction}>
          <button className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-primary-deep hover:bg-cream">
            Exit view
          </button>
        </form>
      </div>
      {blocked && (
        <p role="alert" className="bg-danger px-5 py-2 text-sm font-semibold text-white">
          That change was not saved. You can look around, but you can’t change anything while
          viewing a salon.
        </p>
      )}
    </div>
  );
}
