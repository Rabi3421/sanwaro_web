'use client';

import React, { useState } from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { uploadFile, uploadUrl } from '@/components/partner/upload';
import { PHOTO_KINDS, WEEK_DAYS } from '@/lib/onboarding';

/** Form pieces shared by the signup wizard and the owner's Business profile page. */

export function ChoiceGroup({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">
        {label} <span className="text-primary">*</span>
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-10 rounded-full border px-4 text-sm font-semibold transition-colors',
              value === o.value
                ? 'border-primary bg-primary-soft text-primary-dark'
                : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-foreground'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-danger-foreground">{error}</p>}
    </fieldset>
  );
}

export function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">Weekly off day</legend>
      <p className="text-xs text-muted-foreground">Leave empty if you’re open every day.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {WEEK_DAYS.map((d, i) => {
          const on = value.includes(i);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange(on ? value.filter((x) => x !== i) : [...value, i].sort((a, b) => a - b))
              }
              className={cn(
                'h-10 w-14 rounded-full border text-sm font-semibold transition-colors',
                on
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-muted-foreground hover:border-primary'
              )}
            >
              {d}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function useUploader(privateFiles = false) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const upload = async (files: FileList | null, onDone: (id: string) => void) => {
    if (!files?.length) return;
    setError(null);
    for (const f of Array.from(files)) {
      setBusy((b) => b + 1);
      try {
        onDone(await uploadFile(f, { private: privateFiles }));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Upload failed');
      } finally {
        setBusy((b) => b - 1);
      }
    }
  };
  return { busy, error, upload };
}

export type SalonPhoto = { id: string; kind: string };

/** Photos grouped by kind (shop front, inside, logo, more). */
export function PhotoKindsEditor({
  photos,
  onChange,
  onBusyChange,
}: {
  photos: SalonPhoto[];
  onChange: (update: (all: SalonPhoto[]) => SalonPhoto[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { busy, error, upload } = useUploader();
  React.useEffect(() => onBusyChange?.(busy > 0), [busy, onBusyChange]);

  return (
    <div>
      <div className="space-y-7">
        {PHOTO_KINDS.map((kind) => {
          const mine = photos.filter((p) => p.kind === kind.value);
          const single = kind.value === 'logo';
          return (
            <section key={kind.value}>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                {kind.label}
                {kind.required ? (
                  <span className="text-primary">*</span>
                ) : (
                  <span className="font-normal text-muted-foreground">(optional)</span>
                )}
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {mine.map((p) => (
                  <div
                    key={p.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={uploadUrl(p.id)}
                      alt={kind.label}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => onChange((all) => all.filter((x) => x.id !== p.id))}
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
                    >
                      <Icon name="XMarkIcon" size={16} />
                    </button>
                  </div>
                ))}
                {!(single && mine.length > 0) && (
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary">
                    <Icon name="CameraIcon" size={24} />
                    <span className="text-xs font-semibold">Add</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple={!single}
                      aria-label={`Add ${kind.label.toLowerCase()} photo`}
                      className="sr-only"
                      onChange={(e) => {
                        const files = e.target.files;
                        void upload(files, (id) =>
                          onChange((all) => [...all, { id, kind: kind.value }])
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {busy > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Uploading {busy} photo{busy > 1 ? 's' : ''}…
        </p>
      )}
      {error && <p className="mt-4 text-sm font-medium text-danger-foreground">{error}</p>}
    </div>
  );
}
