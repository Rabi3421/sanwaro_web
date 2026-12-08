'use client';

import React, { useMemo, useRef, useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Icon from '@/components/ui/AppIcon';
import { Input, Select, Textarea, controlClasses } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { serviceCategories } from '@/data/serviceCategories';
import { uploadFile, uploadUrl } from '@/components/partner/upload';
import {
  DOCUMENT_KINDS,
  GENDER_TYPES,
  PHOTO_KINDS,
  SALON_CATEGORIES,
  STARTER_SERVICES,
  STEPS,
  WEEK_DAYS,
  type Application,
  type StepKey,
} from '@/lib/onboarding';
import { saveStep, submitApplication } from './actions';

const PinPicker = dynamic(() => import('@/components/partner/PinPicker'), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-muted" />,
});

type Errors = Record<string, string>;

/** First step whose stored data doesn't pass validation yet. */
function firstIncomplete(app: Application): number {
  const stored = { ...app, gstin: app.gstin ?? '' };
  const i = STEPS.findIndex((s) => !s.schema.safeParse(stored).success);
  return i === -1 ? STEPS.length - 1 : i;
}

export default function Wizard({ initial, phone }: { initial: Application; phone: string }) {
  const [app, setApp] = useState(initial);
  const [step, setStep] = useState(() => firstIncomplete(initial));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  const completed = useMemo(() => {
    const stored = { ...app, gstin: app.gstin ?? '' };
    return STEPS.map((s) => s.schema.safeParse(stored).success);
  }, [app]);

  const go = (i: number) => {
    setStep(i);
    setErrors({});
    setFormError(null);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /** Validates in the browser first for instant feedback, then saves on the server. */
  const save = (key: StepKey, values: unknown, then: () => void) => {
    const def = STEPS.find((s) => s.key === key)!;
    const local = def.schema.safeParse(values);
    if (!local.success) {
      const errs: Errors = {};
      for (const issue of local.error.issues) errs[issue.path.join('.') || '_'] ??= issue.message;
      setErrors(errs);
      setFormError('Please fix the highlighted fields.');
      return;
    }
    start(async () => {
      setErrors({});
      setFormError(null);
      const res = await saveStep(key, values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error ?? 'Please fix the highlighted fields.');
        return;
      }
      setApp(res.application);
      then();
    });
  };

  const submit = (values: unknown) =>
    save('payments', values, () =>
      start(async () => {
        const res = await submitApplication();
        if (!res.ok) {
          setFormError(res.error ?? 'Something is missing.');
          return;
        }
        // The page switches to the status view.
        window.location.reload();
      })
    );

  const props = { app, errors, pending, onBack: step > 0 ? () => go(step - 1) : undefined };

  return (
    <div ref={topRef} className="scroll-mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">
            List your salon
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-foreground md:text-4xl">
            {STEP_HEADINGS[STEPS[step].key]}
          </h1>
        </div>
        <span className="text-sm text-muted-foreground">
          Ref {app.refCode} · saved automatically
        </span>
      </div>

      {app.status === 'CHANGES_NEEDED' && app.reviewNote && (
        <div className="mt-6 rounded-2xl border border-warning bg-warning-soft p-4 text-warning-foreground">
          <p className="font-semibold">Our team asked for changes</p>
          <p className="mt-1 text-sm">“{app.reviewNote}”</p>
        </div>
      )}

      <nav aria-label="Steps" className="mt-8">
        <ol className="grid grid-cols-5 gap-2">
          {STEPS.map((s, i) => {
            const reachable = i <= step || completed.slice(0, i).every(Boolean);
            return (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!reachable || pending}
                  onClick={() => go(i)}
                  aria-current={i === step ? 'step' : undefined}
                  className="group flex w-full flex-col gap-2 text-left disabled:cursor-not-allowed"
                >
                  <span
                    className={cn(
                      'h-1.5 rounded-full transition-colors',
                      i === step ? 'bg-primary' : completed[i] ? 'bg-primary-soft' : 'bg-muted'
                    )}
                  />
                  <span
                    className={cn(
                      'flex items-center gap-1 text-xs font-semibold md:text-sm',
                      i === step ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {completed[i] && i !== step && (
                      <Icon name="CheckCircleIcon" size={14} className="text-success" />
                    )}
                    <span className="hidden sm:inline">{i + 1}.</span> {s.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-8 rounded-3xl border border-border bg-card p-5 md:p-8">
        {step === 0 && (
          <OwnerStep {...props} phone={phone} onSave={(v) => save('owner', v, () => go(1))} />
        )}
        {step === 1 && <SalonStep {...props} onSave={(v) => save('salon', v, () => go(2))} />}
        {step === 2 && <PhotosStep {...props} onSave={(v) => save('photos', v, () => go(3))} />}
        {step === 3 && <ServicesStep {...props} onSave={(v) => save('services', v, () => go(4))} />}
        {step === 4 && <PaymentsStep {...props} onSave={submit} />}

        {formError && (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {formError}
          </p>
        )}
      </div>
    </div>
  );
}

const STEP_HEADINGS: Record<StepKey, string> = {
  owner: 'About you',
  salon: 'Your salon',
  photos: 'Photos of your shop',
  services: 'Services and team',
  payments: 'Payments and documents',
};

interface StepProps<T> {
  app: Application;
  errors: Errors;
  pending: boolean;
  onBack?: () => void;
  onSave: (values: T) => void;
}

function Actions({
  pending,
  onBack,
  label = 'Save & continue',
}: {
  pending: boolean;
  onBack?: () => void;
  label?: string;
}) {
  return (
    <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-6">
      {onBack ? (
        <Button variant="ghost" icon="ArrowLeftIcon" onClick={onBack} disabled={pending}>
          Back
        </Button>
      ) : (
        <span />
      )}
      <Button type="submit" size="lg" icon="ArrowRightIcon" iconPosition="right" disabled={pending}>
        {pending ? 'Saving…' : label}
      </Button>
    </div>
  );
}

/* ---------------- 1. Owner ---------------- */

function OwnerStep({
  app,
  errors,
  pending,
  onBack,
  onSave,
  phone,
}: StepProps<unknown> & { phone: string }) {
  const [ownerName, setName] = useState(app.ownerName ?? '');
  const [ownerEmail, setEmail] = useState(app.ownerEmail ?? '');
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ownerName, ownerEmail });
      }}
      className="space-y-5"
    >
      <Input
        label="Owner’s full name"
        value={ownerName}
        onChange={(e) => setName(e.target.value)}
        error={errors.ownerName}
        required
        autoFocus
      />
      <Input
        label="Email"
        type="email"
        value={ownerEmail}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.ownerEmail}
        hint="Your login link is sent here after approval."
        required
      />
      <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
        <div>
          <p className="text-xs text-muted-foreground">Mobile number</p>
          <p className="font-semibold text-foreground">{phone}</p>
        </div>
        <Badge tone="success" icon="CheckBadgeIcon">
          Verified
        </Badge>
      </div>
      <Actions pending={pending} onBack={onBack} />
    </form>
  );
}

/* ---------------- 2. Salon ---------------- */

function ChoiceGroup({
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

function SalonStep({ app, errors, pending, onBack, onSave }: StepProps<unknown>) {
  const [v, setV] = useState({
    salonName: app.salonName ?? '',
    category: app.category ?? '',
    genderType: app.genderType ?? '',
    address: app.address ?? '',
    city: app.city ?? '',
    pincode: app.pincode ?? '',
    lat: app.lat,
    lng: app.lng,
    opensAt: app.opensAt ?? '09:00',
    closesAt: app.closesAt ?? '21:00',
    weeklyOff: app.weeklyOff ?? [],
  });
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((p) => ({ ...p, [k]: val }));

  const useMyLocation = () => {
    if (!navigator.geolocation)
      return setLocError('Your browser can’t share location. Tap the map instead.');
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setV((p) => ({
          ...p,
          lat: Math.round(pos.coords.latitude * 1e6) / 1e6,
          lng: Math.round(pos.coords.longitude * 1e6) / 1e6,
        }));
      },
      () => {
        setLocating(false);
        setLocError('Couldn’t get your location. Tap the map on your shop instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
      }}
      className="space-y-6"
    >
      <Input
        label="Salon name"
        value={v.salonName}
        onChange={(e) => set('salonName', e.target.value)}
        error={errors.salonName}
        placeholder="e.g. Raju Hair Studio"
        required
        autoFocus
      />
      <ChoiceGroup
        label="Type of shop"
        options={SALON_CATEGORIES}
        value={v.category}
        onChange={(x) => set('category', x)}
        error={errors.category}
      />
      <ChoiceGroup
        label="Who do you serve?"
        options={GENDER_TYPES}
        value={v.genderType}
        onChange={(x) => set('genderType', x)}
        error={errors.genderType}
      />

      <Textarea
        label="Shop address"
        value={v.address}
        onChange={(e) => set('address', e.target.value)}
        error={errors.address}
        placeholder="Shop no., building, street, landmark"
        className="min-h-[88px]"
        required
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="City / town"
          value={v.city}
          onChange={(e) => set('city', e.target.value)}
          error={errors.city}
          placeholder="Bhubaneswar"
          required
        />
        <Input
          label="PIN code"
          inputMode="numeric"
          maxLength={6}
          value={v.pincode}
          onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))}
          error={errors.pincode}
          placeholder="751001"
          required
        />
      </div>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Shop location on the map <span className="text-primary">*</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Customers within 50 km find you by this pin. Tap the map or drag the pin.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon="MapPinIcon"
            onClick={useMyLocation}
            disabled={locating}
          >
            {locating ? 'Finding…' : 'I’m at the shop now'}
          </Button>
        </div>
        <div className="mt-3">
          <PinPicker
            lat={v.lat}
            lng={v.lng}
            onChange={(lat, lng) => setV((p) => ({ ...p, lat, lng }))}
          />
        </div>
        {(locError || errors.lat || errors.lng) && (
          <p className="mt-1.5 text-xs font-medium text-danger-foreground">
            {locError ?? 'Drop the pin on your shop'}
          </p>
        )}
        {v.lat !== null && v.lng !== null && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Pin set at {v.lat.toFixed(5)}, {v.lng.toFixed(5)}
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Opens at"
          type="time"
          value={v.opensAt}
          onChange={(e) => set('opensAt', e.target.value)}
          error={errors.opensAt}
          required
        />
        <Input
          label="Closes at"
          type="time"
          value={v.closesAt}
          onChange={(e) => set('closesAt', e.target.value)}
          error={errors.closesAt}
          required
        />
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-foreground">Weekly off day</legend>
        <p className="text-xs text-muted-foreground">Leave empty if you’re open every day.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEEK_DAYS.map((d, i) => {
            const on = v.weeklyOff.includes(i);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set(
                    'weeklyOff',
                    on ? v.weeklyOff.filter((x) => x !== i) : [...v.weeklyOff, i].sort()
                  )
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
      <Actions pending={pending} onBack={onBack} />
    </form>
  );
}

/* ---------------- 3. Photos ---------------- */

function useUploader(privateFiles = false) {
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

function PhotosStep({ app, errors, pending, onBack, onSave }: StepProps<unknown>) {
  const [photos, setPhotos] = useState(app.photos);
  const { busy, error, upload } = useUploader();
  const stepError = errors.photos;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ photos });
      }}
    >
      <p className="text-sm text-muted-foreground">
        Clear, bright photos get more bookings. Add at least 3: the shop front, the inside, and one
        more.
      </p>
      <div className="mt-6 space-y-7">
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
                      onClick={() => setPhotos((all) => all.filter((x) => x.id !== p.id))}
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
                      className="sr-only"
                      onChange={(e) => {
                        const files = e.target.files;
                        void upload(files, (id) =>
                          setPhotos((all) => [...all, { id, kind: kind.value }])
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
      {(error || stepError) && (
        <p className="mt-4 text-sm font-medium text-danger-foreground">{error ?? stepError}</p>
      )}
      <Actions pending={pending || busy > 0} onBack={onBack} />
    </form>
  );
}

/* ---------------- 4. Services ---------------- */

function ServicesStep({ app, errors, pending, onBack, onSave }: StepProps<unknown>) {
  const [services, setServices] = useState(() =>
    app.services.length
      ? app.services
      : (STARTER_SERVICES[app.category ?? 'BARBER'] ?? STARTER_SERVICES.BARBER).map((s) => ({
          ...s,
        }))
  );
  const [chairs, setChairs] = useState<string>(app.chairs?.toString() ?? '');
  const [staffCount, setStaff] = useState<string>(app.staffCount?.toString() ?? '');

  const update = (i: number, patch: Partial<(typeof services)[number]>) =>
    setServices((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const num = (s: string) => (s.trim() === '' ? (undefined as unknown as number) : Number(s));

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ services, chairs: num(chairs), staffCount: num(staffCount) });
      }}
    >
      <p className="text-sm text-muted-foreground">
        We filled in common services. Change prices, remove what you don’t offer, add the rest. You
        can edit these any time later.
      </p>

      <div className="mt-6 space-y-3">
        <div className="hidden grid-cols-[1fr,170px,100px,90px,36px] gap-2 px-1 text-xs font-semibold text-muted-foreground md:grid">
          <span>Service</span>
          <span>Category</span>
          <span>Price (₹)</span>
          <span>Minutes</span>
          <span />
        </div>
        {services.map((s, i) => (
          <div
            key={i}
            className="grid grid-cols-2 gap-2 rounded-2xl border border-border p-3 md:grid-cols-[1fr,170px,100px,90px,36px] md:border-0 md:p-0"
          >
            <input
              aria-label="Service name"
              className={cn(controlClasses, 'col-span-2 h-11 md:col-span-1')}
              value={s.name}
              placeholder="Service name"
              aria-invalid={errors[`services.${i}.name`] ? true : undefined}
              onChange={(e) => update(i, { name: e.target.value })}
            />
            <select
              aria-label="Category"
              className={cn(controlClasses, 'col-span-2 h-11 md:col-span-1')}
              value={s.category}
              onChange={(e) => update(i, { category: e.target.value })}
            >
              {serviceCategories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Price in rupees"
              inputMode="numeric"
              className={cn(controlClasses, 'h-11')}
              value={Number.isFinite(s.price) ? s.price : ''}
              aria-invalid={errors[`services.${i}.price`] ? true : undefined}
              onChange={(e) =>
                update(i, {
                  price: e.target.value === '' ? NaN : Number(e.target.value.replace(/\D/g, '')),
                })
              }
            />
            <div className="flex gap-2">
              <input
                aria-label="Duration in minutes"
                inputMode="numeric"
                className={cn(controlClasses, 'h-11')}
                value={Number.isFinite(s.durationMin) ? s.durationMin : ''}
                aria-invalid={errors[`services.${i}.durationMin`] ? true : undefined}
                onChange={(e) =>
                  update(i, {
                    durationMin:
                      e.target.value === '' ? NaN : Number(e.target.value.replace(/\D/g, '')),
                  })
                }
              />
              <button
                type="button"
                aria-label={`Remove ${s.name || 'service'}`}
                onClick={() => setServices((all) => all.filter((_, j) => j !== i))}
                className="flex h-11 w-9 flex-shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-danger-soft hover:text-danger-foreground md:hidden"
              >
                <Icon name="TrashIcon" size={18} />
              </button>
            </div>
            <button
              type="button"
              aria-label={`Remove ${s.name || 'service'}`}
              onClick={() => setServices((all) => all.filter((_, j) => j !== i))}
              className="hidden h-11 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-danger-soft hover:text-danger-foreground md:flex"
            >
              <Icon name="TrashIcon" size={18} />
            </button>
          </div>
        ))}
      </div>
      {errors.services && (
        <p className="mt-2 text-xs font-medium text-danger-foreground">{errors.services}</p>
      )}
      {Object.keys(errors).some((k) => k.startsWith('services.')) && (
        <p className="mt-2 text-xs font-medium text-danger-foreground">
          Check the highlighted services: each needs a name, price and minutes.
        </p>
      )}
      <Button
        className="mt-4"
        variant="secondary"
        size="sm"
        icon="PlusIcon"
        onClick={() =>
          setServices((all) => [
            ...all,
            {
              name: '',
              category: all[all.length - 1]?.category ?? 'haircuts',
              price: NaN,
              durationMin: 30,
            },
          ])
        }
      >
        Add service
      </Button>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <Input
          label="Number of chairs"
          inputMode="numeric"
          value={chairs}
          onChange={(e) => setChairs(e.target.value.replace(/\D/g, ''))}
          error={errors.chairs}
          required
        />
        <Input
          label="People working (incl. you)"
          inputMode="numeric"
          value={staffCount}
          onChange={(e) => setStaff(e.target.value.replace(/\D/g, ''))}
          error={errors.staffCount}
          hint="You’ll add each staff member after approval."
          required
        />
      </div>
      <Actions pending={pending} onBack={onBack} />
    </form>
  );
}

/* ---------------- 5. Payments ---------------- */

function PaymentsStep({ app, errors, pending, onBack, onSave }: StepProps<unknown>) {
  const [upiId, setUpi] = useState(app.upiId ?? '');
  const [gstin, setGstin] = useState(app.gstin ?? '');
  const [documents, setDocs] = useState(app.documents);
  const [docKind, setDocKind] = useState<string>(DOCUMENT_KINDS[0].value);
  const [agreed, setAgreed] = useState(false);
  const [agreeError, setAgreeError] = useState(false);
  const { busy, error, upload } = useUploader(true);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!agreed) return setAgreeError(true);
        onSave({ upiId, gstin, documents });
      }}
      className="space-y-6"
    >
      <Input
        label="UPI ID for payments"
        value={upiId}
        onChange={(e) => setUpi(e.target.value.trim())}
        error={errors.upiId}
        placeholder="9876543210@ybl"
        hint="Customers pay you directly. We show this as a QR code at billing."
        icon="QrCodeIcon"
        required
      />
      <Input
        label="GSTIN"
        value={gstin}
        onChange={(e) => setGstin(e.target.value.toUpperCase())}
        error={errors.gstin}
        hint="Optional. Only if your shop is GST registered."
      />

      <div>
        <p className="text-sm font-semibold text-foreground">
          Documents{' '}
          <span className="font-normal text-muted-foreground">
            (optional, speeds up verification)
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          Only the Sanwaro verification team can see these.
        </p>
        <ul className="mt-3 space-y-2">
          {documents.map((d) => (
            <li
              key={d.id}
              className="flex items-center justify-between rounded-xl border border-border px-4 py-2.5 text-sm"
            >
              <a
                href={uploadUrl(d.id)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 font-semibold text-foreground hover:text-primary"
              >
                <Icon name="DocumentTextIcon" size={18} />
                {DOCUMENT_KINDS.find((k) => k.value === d.kind)?.label ?? 'Document'}
              </a>
              <button
                type="button"
                onClick={() => setDocs((all) => all.filter((x) => x.id !== d.id))}
                className="text-xs font-semibold text-muted-foreground hover:text-danger-foreground"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {documents.length < 5 && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Select
              label="Document type"
              hideLabel
              value={docKind}
              onChange={(e) => setDocKind(e.target.value)}
              containerClassName="w-56"
            >
              {DOCUMENT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
            <label
              className={cn(
                'inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-bold text-foreground hover:bg-muted',
                busy > 0 && 'opacity-50'
              )}
            >
              <Icon name="ArrowUpTrayIcon" size={16} />
              {busy > 0 ? 'Uploading…' : 'Upload'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                disabled={busy > 0}
                onChange={(e) => {
                  const kind = docKind;
                  void upload(e.target.files, (id) => setDocs((all) => [...all, { id, kind }]));
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
        {error && <p className="mt-2 text-xs font-medium text-danger-foreground">{error}</p>}
      </div>

      <label className="flex items-start gap-3 rounded-xl bg-muted p-4 text-sm text-foreground">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setAgreeError(false);
          }}
          className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
        />
        <span>
          I own or manage this salon and the details are correct. A Sanwaro executive may call me or
          visit to verify.
          {agreeError && (
            <span className="mt-1 block text-xs font-medium text-danger-foreground">
              Please tick this box to submit.
            </span>
          )}
        </span>
      </label>

      <Actions pending={pending || busy > 0} onBack={onBack} label="Submit for review" />
    </form>
  );
}
