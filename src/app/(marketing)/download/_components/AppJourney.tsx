import React from 'react';
import Icon from '@/components/ui/AppIcon';
import RevealSection from '@/components/marketing/RevealSection';
import SectionHeading from '@/components/marketing/SectionHeading';
import PhoneFrame from '@/components/marketing/phone/PhoneFrame';
import {
  AppointmentsScreen,
  BookingScreen,
  DiscoverScreen,
  SalonScreen,
} from '@/components/marketing/phone/screens';
import { cn } from '@/lib/cn';

const steps = [
  {
    number: '01',
    eyebrow: 'Discover',
    title: 'Salons and studios near you',
    description:
      'Browse local salons, barbershops, beauty parlours and spas. See photos, services and opening hours before you decide.',
    points: ['Search by service or salon name', 'Browse by category', 'Save the places you love'],
    screen: <DiscoverScreen />,
    label: 'App preview: discovering salons near you',
  },
  {
    number: '02',
    eyebrow: 'Choose',
    title: 'The service — and the stylist',
    description:
      "Look through each salon's menu with durations and prices, then pick the team member you want or leave it to the salon.",
    points: ['Clear service menus', 'See who works there', 'Pick a stylist or any available'],
    screen: <SalonScreen />,
    label: 'App preview: a salon page with stylists and services',
  },
  {
    number: '03',
    eyebrow: 'Book',
    title: 'A time that works for you',
    description:
      'See open times for your chosen stylist and confirm in a few taps. No phone calls, no waiting on hold.',
    points: [
      'Available times at a glance',
      'Summary before you confirm',
      'Confirmation in the app',
    ],
    screen: <BookingScreen />,
    label: 'App preview: choosing a date and time',
  },
  {
    number: '04',
    eyebrow: 'Manage',
    title: 'Every appointment in one place',
    description:
      'Keep track of upcoming visits, get reminders, and reschedule or cancel when plans change.',
    points: [
      'Reminders before your visit',
      "Reschedule or cancel, in line with the salon's policy",
      'Share feedback after your visit',
    ],
    screen: <AppointmentsScreen />,
    label: 'App preview: upcoming bookings with a reminder',
  },
];

export default function AppJourney() {
  return (
    <section className="section-padding bg-background">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <RevealSection as="div">
          <SectionHeading
            align="center"
            eyebrow="How the app works"
            title={
              <>
                From browsing to booked, <span className="italic text-primary">in a few taps.</span>
              </>
            }
            description="Everything customers need lives in the Sanwaro app — here's what that looks like."
          />
        </RevealSection>

        <div className="mt-16 flex flex-col gap-20 md:mt-20 md:gap-28">
          {steps.map((step, index) => (
            <RevealSection
              key={step.number}
              as="div"
              stagger={140}
              className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-20"
            >
              {/* Phone */}
              <div
                className={cn(
                  'reveal-on-scroll relative flex justify-center',
                  index % 2 === 1 && 'lg:order-2'
                )}
              >
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-soft md:h-96 md:w-96"
                />
                <PhoneFrame size="lg" label={step.label} className="relative">
                  {step.screen}
                </PhoneFrame>
              </div>

              {/* Copy */}
              <div className="reveal-on-scroll flex flex-col gap-5">
                <div className="flex items-baseline gap-4">
                  <span
                    aria-hidden="true"
                    className="font-display text-6xl leading-none text-primary-soft"
                  >
                    {step.number}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-widest text-primary">
                    {step.eyebrow}
                  </span>
                </div>
                <h3 className="font-display text-3xl leading-tight tracking-tight text-foreground md:text-4xl">
                  {step.title}
                </h3>
                <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
                <ul className="flex flex-col gap-3">
                  {step.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-foreground">
                      <Icon
                        name="CheckCircleIcon"
                        size={18}
                        aria-hidden="true"
                        className="flex-shrink-0 text-success"
                      />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </RevealSection>
          ))}
        </div>
      </div>
    </section>
  );
}
