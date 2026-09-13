import type {
  Booking,
  Customer,
  PartnerNotification,
  ProfileChecklistItem,
  Review,
  Salon,
  Service,
  StaffMember,
} from '@/types/partner';
import { dateKey, startOfDay } from '@/lib/dates';
import { generateBookings } from './bookings';
import { mockCustomers } from './customers';
import { mockNotifications } from './notifications';
import { generateReviews } from './reviews';
import { mockProfileChecklist, mockSalon } from './salon';
import { mockServices } from './services';
import { mockStaff } from './staff';

export interface MockDataset {
  today: Date;
  salon: Salon;
  profileChecklist: ProfileChecklistItem[];
  staff: StaffMember[];
  services: Service[];
  customers: Customer[];
  bookings: Booking[];
  reviews: Review[];
  notifications: PartnerNotification[];
}

const cache = new Map<string, MockDataset>();

/**
 * All partner-dashboard mock data for a given "today". Bookings and reviews are
 * generated deterministically relative to that date, so the schedule always
 * looks current. Call from client components with the date from `useToday()`
 * to avoid server/client date mismatches.
 */
export function getMockData(today: Date): MockDataset {
  const key = dateKey(today);
  const cached = cache.get(key);
  if (cached) return cached;

  const bookings = generateBookings(startOfDay(today));
  const dataset: MockDataset = {
    today: startOfDay(today),
    salon: mockSalon,
    profileChecklist: mockProfileChecklist,
    staff: mockStaff,
    services: mockServices,
    customers: mockCustomers,
    bookings,
    reviews: generateReviews(bookings),
    notifications: mockNotifications,
  };
  cache.set(key, dataset);
  return dataset;
}

export * from './selectors';
