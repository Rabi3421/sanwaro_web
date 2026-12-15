'use client';

import React, { useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { Input, Textarea } from '@/components/ui/Field';
import { ChoiceGroup, PhotoKindsEditor, WeekdayPicker } from '@/components/partner/SalonFields';
import { GENDER_TYPES, SALON_CATEGORIES } from '@/lib/onboarding';
import type { SalonProfile } from '@/server/salon-profile';
import { updateProfileAction } from './actions';

const PinPicker = dynamic(() => import('@/components/partner/PinPicker'), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-muted" />,
});

export default function ProfileForm({ initial }: { initial: SalonProfile }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof SalonProfile>(k: K, val: SalonProfile[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const save = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const res = await updateProfileAction(v);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setError(res.error ?? 'Some details need fixing. Check the fields marked in red.');
        return;
      }
      setSaved(true);
      router.refresh();
    });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="pb-28"
    >
      <h1 className="font-display text-3xl font-semibold text-foreground">Business profile</h1>
      <p className="mt-1 text-muted-foreground">
        What customers see about your salon, and the UPI ID used for payment QR codes.
      </p>

      <div className="mt-8 space-y-6">
        <Card>
          <CardHeader title="About your salon" />
          <div className="mt-5 space-y-6">
            <Input
              label="Salon name"
              value={v.salonName}
              onChange={(e) => set('salonName', e.target.value)}
              error={errors.salonName}
              required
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
              label="About (optional)"
              value={v.description}
              onChange={(e) => set('description', e.target.value)}
              error={errors.description}
              placeholder="e.g. Family barber shop since 2010. AC, card and UPI accepted."
              hint={`${v.description.length}/500`}
              className="min-h-[88px]"
            />
            <Input
              label="Salon phone"
              type="tel"
              inputMode="numeric"
              value={v.phone}
              onChange={(e) => set('phone', e.target.value)}
              error={errors.phone}
              hint="Customers can call this number."
              containerClassName="max-w-xs"
              required
            />
            <Input
              label="Salon email"
              type="email"
              value={v.email}
              onChange={(e) => set('email', e.target.value.trim())}
              error={errors.email}
              placeholder="hello@yoursalon.com"
              hint="Emails we send for your salon (like your team’s logins) show your salon’s name, and replies come here. Leave empty to use your own email."
              containerClassName="max-w-sm"
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Payments"
            description="Bills show a QR code for this UPI ID. Money goes straight to you."
          />
          <div className="mt-5">
            <Input
              label="UPI ID"
              value={v.upiId}
              onChange={(e) => set('upiId', e.target.value.trim())}
              error={errors.upiId}
              placeholder="9876543210@ybl"
              hint="Check it in your UPI app (PhonePe, GPay, Paytm) under your profile."
              containerClassName="max-w-sm"
              required
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Address & location" />
          <div className="mt-5 space-y-5">
            <Textarea
              label="Shop address"
              value={v.address}
              onChange={(e) => set('address', e.target.value)}
              error={errors.address}
              className="min-h-[72px]"
              required
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label="City / town"
                value={v.city}
                onChange={(e) => set('city', e.target.value)}
                error={errors.city}
                required
              />
              <Input
                label="PIN code"
                inputMode="numeric"
                maxLength={6}
                value={v.pincode}
                onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))}
                error={errors.pincode}
                required
              />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Shop pin on the map</p>
              <p className="mb-3 text-xs text-muted-foreground">
                Customers within 50 km find you by this pin. Tap the map or drag the pin to move it.
              </p>
              <PinPicker
                lat={v.lat}
                lng={v.lng}
                onChange={(lat, lng) => {
                  setSaved(false);
                  setV((p) => ({ ...p, lat, lng }));
                }}
              />
              {(errors.lat || errors.lng) && (
                <p className="mt-1.5 text-xs font-medium text-danger-foreground">
                  Drop the pin on your shop
                </p>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Opening hours" />
          <div className="mt-5 space-y-5">
            <div className="grid max-w-md gap-5 sm:grid-cols-2">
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
            <WeekdayPicker value={v.weeklyOff} onChange={(d) => set('weeklyOff', d)} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Photos" description="The shop front photo is your cover picture." />
          <div className="mt-5">
            <PhotoKindsEditor
              photos={v.photos}
              onChange={(update) => {
                setSaved(false);
                setV((p) => ({ ...p, photos: update(p.photos) }));
              }}
              onBusyChange={setUploading}
            />
            {!v.photos.some((p) => p.kind === 'front') && (
              <p className="mt-3 flex gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
                <Icon name="ExclamationTriangleIcon" size={18} className="flex-shrink-0" />
                Add a shop front photo. Salons with photos get more customers.
              </p>
            )}
            {errors.photos && (
              <p className="mt-3 text-sm font-medium text-danger-foreground">{errors.photos}</p>
            )}
          </div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur md:left-64">
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-3 md:px-10">
          {error && (
            <p role="alert" className="mr-auto text-sm font-medium text-danger-foreground">
              {error}
            </p>
          )}
          {saved && !dirty && !error && (
            <p className="mr-auto flex items-center gap-1 text-sm font-semibold text-success-foreground">
              <Icon name="CheckCircleIcon" size={18} /> Saved
            </p>
          )}
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                setV(initial);
                setErrors({});
                setError(null);
              }}
            >
              Discard changes
            </Button>
          )}
          <Button type="submit" disabled={pending || uploading || !dirty}>
            {pending ? 'Saving…' : uploading ? 'Uploading…' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}
