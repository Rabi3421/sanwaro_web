import type { PartnerNotification } from '@/types/partner';

export const mockNotifications: PartnerNotification[] = [
  {
    id: 'nt-1',
    kind: 'booking',
    title: 'New booking request',
    body: 'Neha Tripathy requested a Classic Manicure.',
    minutesAgo: 12,
    read: false,
    href: '/partner/dashboard/bookings',
  },
  {
    id: 'nt-2',
    kind: 'review',
    title: 'New 5-star review',
    body: 'A customer rated their Hair Spa 5 stars.',
    minutesAgo: 95,
    read: false,
    href: '/partner/dashboard/reviews',
  },
  {
    id: 'nt-3',
    kind: 'cancellation',
    title: 'Booking cancelled',
    body: 'A customer cancelled tomorrow’s 11:00 AM appointment.',
    minutesAgo: 240,
    read: true,
    href: '/partner/dashboard/bookings',
  },
  {
    id: 'nt-4',
    kind: 'system',
    title: 'Complete your profile',
    body: 'Add 4 more photos to help customers choose your salon.',
    minutesAgo: 1440,
    read: true,
    href: '/partner/dashboard/profile',
  },
];
