import React from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { minutesLabel, toMinutes } from '@/lib/slots';
import type { NearbySalon } from '@/server/booking';
import { CATEGORY_LABEL, SERVES_LABEL, km } from './labels';

/** One salon in the "near you" list. Real photo if the salon has one, else its initial. */
export default function SalonResultCard({ salon, href }: { salon: NearbySalon; href: string }) {
  return (
    <Link
      href={href}
      className="group flex overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover"
    >
      <div className="relative w-28 flex-shrink-0 sm:w-40">
        {salon.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={salon.coverImage}
            alt={`${salon.name} shop front`}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-primary-soft font-display text-4xl font-semibold text-primary"
          >
            {salon.name.charAt(0)}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="truncate text-base font-bold text-foreground">{salon.name}</h3>
          <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-foreground">
            {km(salon.km)}
          </span>
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {CATEGORY_LABEL[salon.category] ?? salon.category} · {SERVES_LABEL[salon.genderType]} ·{' '}
          {salon.city}
        </p>
        <p className="flex items-center gap-1.5 text-sm">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              salon.openNow ? 'bg-success' : 'bg-muted-foreground'
            )}
            aria-hidden="true"
          />
          <span
            className={
              salon.openNow ? 'font-semibold text-success-foreground' : 'text-muted-foreground'
            }
          >
            {salon.openNow ? 'Open now' : 'Closed now'}
          </span>
          <span className="text-muted-foreground">
            · {minutesLabel(toMinutes(salon.opensAt))} – {minutesLabel(toMinutes(salon.closesAt))}
          </span>
        </p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="text-sm text-muted-foreground">
            {salon.fromPrice != null ? (
              <>
                From <span className="font-bold text-foreground">₹{salon.fromPrice}</span>
              </>
            ) : (
              'Prices at the salon'
            )}
          </span>
          {salon.bookable ? (
            <span className="flex items-center gap-1 text-sm font-bold text-primary transition-all group-hover:gap-2">
              Book a time <Icon name="ArrowRightIcon" size={14} />
            </span>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">Walk in only</span>
          )}
        </div>
      </div>
    </Link>
  );
}
