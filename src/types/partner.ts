import type { ServiceCategorySlug } from './catalog';

/*
 * Salon-partner domain types. Dates in mock data are stored as `dayOffset`
 * (whole days relative to "today": 0 = today, -1 = yesterday, 3 = in three days)
 * so the dashboard always shows a realistic, current-looking schedule.
 */

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** 24-hour clock time, e.g. "09:30" or "18:45". */
export type ClockTime = string;

export type BusinessCategory =
  | 'unisex-salon'
  | 'mens-salon'
  | 'beauty-parlour'
  | 'spa-wellness'
  | 'makeup-studio'
  | 'nail-studio'
  | 'bridal-studio';

export type SalonStatus = 'draft' | 'in-review' | 'live' | 'paused';

/** `instant`: bookings are confirmed automatically. `request`: the salon accepts each one. */
export type BookingMode = 'instant' | 'request';

export interface Address {
  line1: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
}

export interface DayHours {
  day: Weekday;
  isOpen: boolean;
  open: ClockTime;
  close: ClockTime;
}

export interface GalleryImage {
  src: string;
  alt: string;
}

export interface SalonPolicies {
  cancellationWindowHours: number;
  lateArrivalGraceMin: number;
  notes: string[];
}

export interface Salon {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: BusinessCategory;
  status: SalonStatus;
  owner: { name: string; firstName: string; email: string; phone: string };
  contact: { phone: string; email: string };
  address: Address;
  location: { lat: number; lng: number };
  openingHours: DayHours[];
  bookingMode: BookingMode;
  policies: SalonPolicies;
  coverImage: GalleryImage;
  gallery: GalleryImage[];
  recommendedPhotoCount: number;
}

export interface ProfileChecklistItem {
  id: string;
  label: string;
  done: boolean;
  hint?: string;
}

export type StaffColorIndex = 1 | 2 | 3 | 4 | 5 | 6;
export type StaffStatus = 'active' | 'on-leave' | 'inactive';

export interface TimeOff {
  startOffset: number;
  endOffset: number;
  reason: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  photo?: string;
  colorIndex: StaffColorIndex;
  status: StaffStatus;
  phone: string;
  /** ISO date, e.g. "2023-04-11". */
  joinedOn: string;
  specialties: string[];
  workingDays: Weekday[];
  shift: { start: ClockTime; end: ClockTime };
  timeOff: TimeOff[];
}

export type ServiceStatus = 'active' | 'disabled';

export interface Service {
  id: string;
  name: string;
  categorySlug: ServiceCategorySlug;
  description: string;
  priceINR: number;
  durationMin: number;
  /** Staff who can perform this service (single source of truth for assignments). */
  staffIds: string[];
  status: ServiceStatus;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  /** Day offset when they became a customer (long-standing customers are far in the past). */
  customerSince: number;
}

export type BookingStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
export type BookingSource = 'app' | 'walk-in' | 'phone';

export interface Booking {
  id: string;
  /** Human-friendly booking reference shown to salon and customer. */
  reference: string;
  customerId: string;
  serviceId: string;
  staffId: string;
  dayOffset: number;
  startTime: ClockTime;
  durationMin: number;
  amountINR: number;
  status: BookingStatus;
  source: BookingSource;
  createdDayOffset: number;
  note?: string;
}

export type Rating = 1 | 2 | 3 | 4 | 5;

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  serviceId: string;
  staffId: string;
  rating: Rating;
  comment: string;
  dayOffset: number;
  reply?: { text: string; dayOffset: number };
}

export type NotificationKind = 'booking' | 'cancellation' | 'review' | 'system';

export interface PartnerNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  minutesAgo: number;
  read: boolean;
  href?: string;
}
