import React from 'react';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import ScreenShell from './ScreenShell';

/*
 * Illustrative Sanwaro app screens for marketing pages. Names, prices and times are
 * example UI content, not real listings. Images are decorative (PhoneFrame carries the label).
 */

const images = {
  studio: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png',
  bright: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f4b93a63-1774475924125.png',
  barber: 'https://images.unsplash.com/photo-1442595449221-4697415c7fe0?w=480&q=70',
  spa: 'https://images.unsplash.com/photo-1651065213855-e6094f99ee65?w=480&q=70',
};

function Thumb({ src, className }: { src: string; className?: string }) {
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <AppImage src={src} alt="" fill sizes="240px" className="object-cover" />
    </div>
  );
}

export function DiscoverScreen() {
  const nearby = [
    {
      name: 'Aarna Salon & Studio',
      meta: 'Hair · Skin · Bridal',
      distance: '1.2 km',
      image: images.studio,
    },
    {
      name: 'Northside Barbers',
      meta: 'Fades · Beard · Shaves',
      distance: '2.0 km',
      image: images.barber,
    },
  ];

  return (
    <ScreenShell tab="discover">
      <div className="px-4 pt-1">
        <p className="flex items-center gap-1 text-[9px] font-medium text-muted-foreground">
          <Icon name="MapPinIcon" size={10} className="text-primary" aria-hidden="true" />
          Current location
        </p>
        <p className="mt-0.5 font-display text-lg leading-tight text-foreground">Find your salon</p>
        <div className="mt-2.5 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-[9px] text-muted-foreground">
          <Icon name="MagnifyingGlassIcon" size={11} aria-hidden="true" />
          Search services or salons
        </div>
        <div className="mt-3 flex gap-1.5 overflow-hidden">
          {['Haircut', 'Colour', 'Facial', 'Nails', 'Spa'].map((chip, i) => (
            <span
              key={chip}
              className={cn(
                'flex-shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold',
                i === 0 ? 'bg-primary text-white' : 'border border-border bg-card text-foreground'
              )}
            >
              {chip}
            </span>
          ))}
        </div>
        <div className="mt-3.5 flex items-center justify-between">
          <p className="text-[11px] font-bold text-foreground">Near you</p>
          <p className="text-[9px] font-semibold text-primary">See map</p>
        </div>
        <div className="mt-2 flex flex-col gap-2.5">
          {nearby.map((salon) => (
            <div
              key={salon.name}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="relative">
                <Thumb src={salon.image} className="h-16" />
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-1.5 py-0.5 text-[7px] font-bold text-success-foreground">
                  Open today
                </span>
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-white/90">
                  <Icon name="HeartIcon" size={10} className="text-foreground" aria-hidden="true" />
                </span>
              </div>
              <div className="px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[10px] font-bold text-foreground">{salon.name}</p>
                  <p className="flex-shrink-0 text-[8px] text-muted-foreground">{salon.distance}</p>
                </div>
                <p className="text-[8px] text-muted-foreground">{salon.meta}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ScreenShell>
  );
}

export function SalonScreen() {
  const staff = [
    { name: 'Any', initial: '✦' },
    { name: 'Aarav', initial: 'A' },
    { name: 'Sneha', initial: 'S', selected: true },
    { name: 'Rohit', initial: 'R' },
  ];
  const services = [
    { name: "Women's Haircut", duration: '45 min', price: '₹650' },
    { name: 'Hair Spa', duration: '60 min', price: '₹1,200', selected: true },
    { name: 'Root Touch-up', duration: '60 min', price: '₹1,200' },
    { name: 'Blow-dry & Styling', duration: '40 min', price: '₹550' },
  ];

  return (
    <ScreenShell overlayStatusBar statusTone="light">
      <div className="relative h-32">
        <Thumb src={images.studio} className="h-full" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/10" />
        <span className="absolute left-3 top-10 flex h-6 w-6 items-center justify-center rounded-full bg-white/90">
          <Icon name="ChevronLeftIcon" size={12} className="text-foreground" aria-hidden="true" />
        </span>
        <span className="absolute right-3 top-10 flex h-6 w-6 items-center justify-center rounded-full bg-white/90">
          <Icon
            name="HeartIcon"
            variant="solid"
            size={12}
            className="text-primary"
            aria-hidden="true"
          />
        </span>
      </div>
      <div className="px-4 pt-3">
        <p className="text-[13px] font-bold leading-tight text-foreground">
          Aarna Salon &amp; Studio
        </p>
        <p className="mt-0.5 text-[9px] text-muted-foreground">
          Unisex salon · 1.2 km · Open today
        </p>
        <p className="mt-3 text-[10px] font-bold text-foreground">Choose a stylist</p>
        <div className="mt-2 flex gap-3">
          {staff.map((member) => (
            <span key={member.name} className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold',
                  member.selected
                    ? 'bg-primary text-white ring-2 ring-primary ring-offset-2 ring-offset-background'
                    : 'bg-primary-soft text-primary-dark'
                )}
              >
                {member.initial}
              </span>
              <span className="text-[8px] font-medium text-muted-foreground">{member.name}</span>
            </span>
          ))}
        </div>
        <p className="mt-3 text-[10px] font-bold text-foreground">Services</p>
        <div className="mt-1 divide-y divide-border">
          {services.map((service) => (
            <div key={service.name} className="flex items-center justify-between py-2">
              <div>
                <p className="text-[10px] font-semibold text-foreground">{service.name}</p>
                <p className="text-[8px] text-muted-foreground">{service.duration}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-foreground">{service.price}</span>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full',
                    service.selected
                      ? 'bg-primary text-white'
                      : 'border border-border text-foreground'
                  )}
                >
                  <Icon
                    name={service.selected ? 'CheckIcon' : 'PlusIcon'}
                    size={10}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-border bg-card px-4 pb-5 pt-3">
        <div>
          <p className="text-[8px] text-muted-foreground">1 service · 60 min · with Sneha</p>
          <p className="text-[11px] font-bold text-foreground">₹1,200</p>
        </div>
        <span className="rounded-full bg-primary px-4 py-1.5 text-[10px] font-bold text-white">
          Continue
        </span>
      </div>
    </ScreenShell>
  );
}

export function BookingScreen() {
  const days = [
    { day: 'Mon', date: '14' },
    { day: 'Tue', date: '15' },
    { day: 'Wed', date: '16', selected: true },
    { day: 'Thu', date: '17' },
    { day: 'Fri', date: '18' },
  ];
  const groups = [
    {
      label: 'Morning',
      slots: [{ time: '11:00', taken: true }, { time: '11:30' }, { time: '12:15' }],
    },
    {
      label: 'Afternoon',
      slots: [
        { time: '2:45' },
        { time: '3:30', selected: true },
        { time: '4:15' },
        { time: '5:00', taken: true },
        { time: '6:00' },
      ],
    },
  ];

  return (
    <ScreenShell>
      <div className="px-4">
        <div className="flex items-center gap-2 pt-1">
          <Icon name="ChevronLeftIcon" size={13} className="text-foreground" aria-hidden="true" />
          <p className="text-[12px] font-bold text-foreground">Book appointment</p>
        </div>
        <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5">
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10px] font-bold text-primary-dark">
            S
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-foreground">Hair Spa · 60 min</p>
            <p className="truncate text-[8px] text-muted-foreground">
              with Sneha · Aarna Salon &amp; Studio
            </p>
          </div>
        </div>
        <p className="mt-3.5 text-[10px] font-bold text-foreground">September</p>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {days.map((d) => (
            <span
              key={d.date}
              className={cn(
                'flex flex-col items-center rounded-xl py-1.5',
                d.selected
                  ? 'bg-primary text-white'
                  : 'border border-border bg-card text-foreground'
              )}
            >
              <span
                className={cn('text-[7px]', d.selected ? 'text-white/80' : 'text-muted-foreground')}
              >
                {d.day}
              </span>
              <span className="text-[11px] font-bold">{d.date}</span>
            </span>
          ))}
        </div>
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mt-3.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </p>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {group.slots.map((slot) => (
                <span
                  key={slot.time}
                  className={cn(
                    'rounded-lg py-1.5 text-center text-[9px] font-semibold',
                    'selected' in slot && slot.selected
                      ? 'bg-primary text-white'
                      : 'taken' in slot && slot.taken
                        ? 'bg-muted text-muted-foreground line-through'
                        : 'border border-border bg-card text-foreground'
                  )}
                >
                  {slot.time}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 border-t border-border bg-card px-4 pb-5 pt-3">
        <div className="mb-2 flex justify-between text-[9px]">
          <span className="text-muted-foreground">Wed, 16 Sept · 3:30 PM</span>
          <span className="font-bold text-foreground">₹1,200</span>
        </div>
        <span className="block rounded-full bg-primary py-2 text-center text-[10px] font-bold text-white">
          Confirm booking
        </span>
      </div>
    </ScreenShell>
  );
}

export function AppointmentsScreen() {
  const saved = [
    { name: 'Lumen', image: images.bright },
    { name: 'Northside', image: images.barber },
    { name: 'Kaya Spa', image: images.spa },
  ];

  return (
    <ScreenShell tab="bookings">
      <div className="px-4 pt-1">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-2.5 shadow-card-hover">
          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary-soft">
            <Icon name="BellIcon" size={13} className="text-primary" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-bold text-foreground">Reminder</p>
            <p className="truncate text-[8px] text-muted-foreground">
              Hair Spa tomorrow at 3:30 PM
            </p>
          </div>
          <span className="ml-auto text-[8px] text-muted-foreground">now</span>
        </div>

        <p className="mt-3 font-display text-lg leading-tight text-foreground">Your bookings</p>
        <div className="mt-2 flex gap-4 border-b border-border text-[10px] font-semibold">
          <span className="-mb-px border-b-2 border-primary pb-1.5 text-foreground">Upcoming</span>
          <span className="pb-1.5 text-muted-foreground">Past</span>
        </div>

        <div className="mt-3 rounded-xl border border-border bg-card p-2.5">
          <div className="flex gap-2.5">
            <Thumb src={images.studio} className="h-11 w-11 flex-shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1">
                <p className="truncate text-[10px] font-bold text-foreground">
                  Aarna Salon &amp; Studio
                </p>
                <span className="flex-shrink-0 rounded-full bg-success-soft px-1.5 py-0.5 text-[7px] font-bold text-success-foreground">
                  Confirmed
                </span>
              </div>
              <p className="text-[9px] text-muted-foreground">Hair Spa · with Sneha</p>
              <p className="mt-0.5 text-[9px] font-semibold text-foreground">
                Wed, 16 Sept · 3:30 PM
              </p>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <span className="rounded-full border border-border py-1.5 text-center text-[9px] font-bold text-foreground">
              Reschedule
            </span>
            <span className="rounded-full bg-danger-soft py-1.5 text-center text-[9px] font-bold text-danger-foreground">
              Cancel
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="text-[10px] font-bold text-foreground">Saved salons</p>
          <p className="text-[8px] font-semibold text-primary">See all</p>
        </div>
        <div className="mt-2 flex gap-3">
          {saved.map((salon) => (
            <span key={salon.name} className="flex flex-col items-center gap-1">
              <Thumb
                src={salon.image}
                className="h-10 w-10 rounded-full ring-2 ring-primary-soft"
              />
              <span className="text-[8px] text-muted-foreground">{salon.name}</span>
            </span>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-cream p-2.5">
          <div>
            <p className="text-[9px] font-bold text-foreground">Men&apos;s Haircut · Completed</p>
            <p className="text-[8px] text-muted-foreground">How was your visit?</p>
          </div>
          <span className="flex gap-0.5 text-gold">
            {[1, 2, 3, 4, 5].map((star) => (
              <Icon key={star} name="StarIcon" size={10} aria-hidden="true" />
            ))}
          </span>
        </div>
      </div>
    </ScreenShell>
  );
}
