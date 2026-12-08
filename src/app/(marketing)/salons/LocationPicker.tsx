'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { Input } from '@/components/ui/Field';
import { placeHref } from '@/components/booking/labels';

const KEY = 'sw_place';
type Saved = { label: string; lat: number; lng: number };

/** Remembers the place being searched, so the next visit can offer it. */
export function RememberPlace(p: Saved) {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      // private mode
    }
  }, [p]);
  return null;
}

export default function LocationPicker({
  cities,
  where,
  notFound,
}: {
  cities: { label: string; lat: number; lng: number; salons: number }[];
  where: string;
  notFound: boolean;
}) {
  const router = useRouter();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<Saved | null>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (s && typeof s.lat === 'number' && typeof s.lng === 'number') setLast(s);
    } catch {
      // ignore
    }
  }, []);

  const useMyLocation = () => {
    if (!navigator.geolocation)
      return setError('This browser can’t share your location. Type your city or pincode instead.');
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        router.push(
          placeHref({ label: 'Your location', lat: pos.coords.latitude, lng: pos.coords.longitude })
        );
      },
      () => {
        setLocating(false);
        setError('Location is turned off for this site. Type your city or pincode instead.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card p-6 shadow-card md:p-8">
      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        className="btn-primary flex h-14 w-full items-center justify-center gap-2.5 rounded-full text-base"
      >
        <Icon name="MapPinIcon" size={20} />
        {locating ? 'Finding you…' : 'Use my current location'}
      </button>

      <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>

      <form action="/salons" className="flex gap-2">
        <Input
          name="where"
          defaultValue={where}
          label="City or pincode"
          hideLabel
          placeholder="City or 6-digit pincode"
          icon="MagnifyingGlassIcon"
          containerClassName="flex-1"
          error={
            notFound ? `We don’t have salons near “${where}” yet. Try a nearby city.` : undefined
          }
        />
        <button className="h-12 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground hover:border-primary">
          Search
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning-foreground"
        >
          {error}
        </p>
      )}

      {(last || cities.length > 0) && (
        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick pick
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {last && (
              <Link
                href={placeHref(last)}
                className="tag-pill inline-flex items-center gap-1 hover:text-primary"
              >
                <Icon name="ClockIcon" size={14} /> {last.label}
              </Link>
            )}
            {cities
              .filter((c) => c.label !== last?.label)
              .map((c) => (
                <Link key={c.label} href={placeHref(c)} className="tag-pill hover:text-primary">
                  {c.label}
                </Link>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
