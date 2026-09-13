import type { Booking, BookingStatus, ProfileChecklistItem, Rating, Review } from '@/types/partner';
import type { MockDataset } from './index';

/** Bookings that represent a real (or still expected) visit. */
const VISIT_STATUSES: BookingStatus[] = ['requested', 'confirmed', 'completed'];
export const isVisit = (booking: Booking) => VISIT_STATUSES.includes(booking.status);

export function indexById<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function getBookingsForDay(data: MockDataset, dayOffset: number): Booking[] {
  return data.bookings.filter((booking) => booking.dayOffset === dayOffset);
}

export function getBookingsInRange(
  data: MockDataset,
  fromOffset: number,
  toOffset: number
): Booking[] {
  return data.bookings.filter((b) => b.dayOffset >= fromOffset && b.dayOffset <= toOffset);
}

/** Customers who joined within the range and have visited since. */
export function countNewCustomers(data: MockDataset, fromOffset: number, toOffset: number): number {
  return data.customers.filter(
    (customer) =>
      customer.customerSince >= fromOffset &&
      customer.customerSince <= toOffset &&
      data.bookings.some(
        (b) =>
          b.customerId === customer.id &&
          isVisit(b) &&
          b.dayOffset >= customer.customerSince &&
          b.dayOffset <= toOffset
      )
  ).length;
}

export interface ComparedStat {
  value: number;
  /** Same weekday last week, for the "vs last week" hint. */
  previous: number;
}

export interface OverviewStats {
  todaysBookings: ComparedStat;
  upcomingAppointments: number;
  todaysRevenueINR: ComparedStat;
  newCustomers: ComparedStat;
}

export function getOverviewStats(data: MockDataset): OverviewStats {
  const today = getBookingsForDay(data, 0).filter(isVisit);
  const lastWeek = getBookingsForDay(data, -7).filter(isVisit);

  return {
    todaysBookings: { value: today.length, previous: lastWeek.length },
    upcomingAppointments: getBookingsInRange(data, 1, 7).filter(
      (b) => b.status === 'confirmed' || b.status === 'requested'
    ).length,
    todaysRevenueINR: {
      value: sum(today.map((b) => b.amountINR)),
      previous: sum(lastWeek.filter((b) => b.status === 'completed').map((b) => b.amountINR)),
    },
    newCustomers: {
      value: countNewCustomers(data, 0, 0),
      previous: countNewCustomers(data, -7, -7),
    },
  };
}

export interface CustomerSummary {
  customerId: string;
  customerSince: number;
  lastVisitOffset: number | null;
  nextVisitOffset: number | null;
  totalAppointments: number;
  totalSpentINR: number;
  favoriteServiceId: string | null;
}

/** One row per customer with at least one booking, most recent visit first. */
export function getCustomerSummaries(data: MockDataset): CustomerSummary[] {
  const summaries: CustomerSummary[] = [];

  for (const customer of data.customers) {
    const own = data.bookings.filter((b) => b.customerId === customer.id);
    if (own.length === 0) continue;

    const completed = own.filter((b) => b.status === 'completed');
    const upcoming = own.filter(
      (b) => b.dayOffset >= 0 && (b.status === 'confirmed' || b.status === 'requested')
    );
    const serviceCounts = new Map<string, number>();
    completed.forEach((b) =>
      serviceCounts.set(b.serviceId, (serviceCounts.get(b.serviceId) ?? 0) + 1)
    );
    const favorite = Array.from(serviceCounts.entries()).sort((a, b) => b[1] - a[1])[0];

    summaries.push({
      customerId: customer.id,
      customerSince: customer.customerSince,
      lastVisitOffset: completed.length ? Math.max(...completed.map((b) => b.dayOffset)) : null,
      nextVisitOffset: upcoming.length ? Math.min(...upcoming.map((b) => b.dayOffset)) : null,
      totalAppointments: completed.length,
      totalSpentINR: sum(completed.map((b) => b.amountINR)),
      favoriteServiceId: favorite ? favorite[0] : null,
    });
  }

  return summaries.sort(
    (a, b) => (b.lastVisitOffset ?? -Infinity) - (a.lastVisitOffset ?? -Infinity)
  );
}

export interface ReviewSummary {
  average: number;
  count: number;
  distribution: Record<Rating, number>;
}

export function getReviewSummary(reviews: Review[]): ReviewSummary {
  const distribution: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviews.forEach((review) => {
    distribution[review.rating] += 1;
  });
  const average = reviews.length ? sum(reviews.map((r) => r.rating)) / reviews.length : 0;
  return { average: Math.round(average * 10) / 10, count: reviews.length, distribution };
}

export function getProfileCompleteness(checklist: ProfileChecklistItem[]) {
  const done = checklist.filter((item) => item.done).length;
  return { done, total: checklist.length, percent: Math.round((done / checklist.length) * 100) };
}

export interface DailyPoint {
  dayOffset: number;
  bookings: number;
  completed: number;
  revenueINR: number;
}

export function getDailySeries(
  data: MockDataset,
  fromOffset: number,
  toOffset: number
): DailyPoint[] {
  const points: DailyPoint[] = [];
  for (let dayOffset = fromOffset; dayOffset <= toOffset; dayOffset++) {
    const day = getBookingsForDay(data, dayOffset);
    const completed = day.filter((b) => b.status === 'completed');
    points.push({
      dayOffset,
      bookings: day.filter(isVisit).length,
      completed: completed.length,
      revenueINR: sum(completed.map((b) => b.amountINR)),
    });
  }
  return points;
}

export interface AnalyticsMetrics {
  bookings: number;
  completed: number;
  revenueINR: number;
  averageBookingValueINR: number;
  newCustomers: number;
  repeatCustomers: number;
  cancellationRate: number;
}

export type AnalyticsRange = 7 | 14 | 30;

export interface AnalyticsReport {
  rangeDays: AnalyticsRange;
  current: AnalyticsMetrics;
  previous: AnalyticsMetrics;
  daily: DailyPoint[];
  topServices: { serviceId: string; bookings: number; revenueINR: number }[];
  topStaff: {
    staffId: string;
    bookings: number;
    revenueINR: number;
    averageRating: number | null;
  }[];
}

function getMetrics(data: MockDataset, fromOffset: number, toOffset: number): AnalyticsMetrics {
  const inRange = getBookingsInRange(data, fromOffset, toOffset);
  const completed = inRange.filter((b) => b.status === 'completed');
  const revenueINR = sum(completed.map((b) => b.amountINR));

  const customersInRange = new Set(completed.map((b) => b.customerId));
  const repeatCustomers = Array.from(customersInRange).filter((customerId) =>
    data.bookings.some(
      (b) => b.customerId === customerId && b.status === 'completed' && b.dayOffset < fromOffset
    )
  ).length;

  return {
    bookings: inRange.length,
    completed: completed.length,
    revenueINR,
    averageBookingValueINR: completed.length ? Math.round(revenueINR / completed.length) : 0,
    newCustomers: countNewCustomers(data, fromOffset, toOffset),
    repeatCustomers,
    cancellationRate: inRange.length
      ? inRange.filter((b) => b.status === 'cancelled').length / inRange.length
      : 0,
  };
}

/** Metrics for the last `rangeDays` days (including today) vs the period before. */
export function getAnalytics(data: MockDataset, rangeDays: AnalyticsRange): AnalyticsReport {
  const from = -(rangeDays - 1);
  const completed = getBookingsInRange(data, from, 0).filter((b) => b.status === 'completed');

  const byService = new Map<string, { bookings: number; revenueINR: number }>();
  const byStaff = new Map<string, { bookings: number; revenueINR: number }>();
  for (const booking of completed) {
    for (const [map, key] of [
      [byService, booking.serviceId],
      [byStaff, booking.staffId],
    ] as const) {
      const entry = map.get(key) ?? { bookings: 0, revenueINR: 0 };
      entry.bookings += 1;
      entry.revenueINR += booking.amountINR;
      map.set(key, entry);
    }
  }

  const reviewsInRange = data.reviews.filter((r) => r.dayOffset >= from);

  return {
    rangeDays,
    current: getMetrics(data, from, 0),
    previous: getMetrics(data, from - rangeDays, from - 1),
    daily: getDailySeries(data, from, 0),
    topServices: Array.from(byService, ([serviceId, entry]) => ({ serviceId, ...entry }))
      .sort((a, b) => b.revenueINR - a.revenueINR)
      .slice(0, 5),
    topStaff: Array.from(byStaff, ([staffId, entry]) => {
      const staffReviews = reviewsInRange.filter((r) => r.staffId === staffId);
      return {
        staffId,
        ...entry,
        averageRating: staffReviews.length ? getReviewSummary(staffReviews).average : null,
      };
    }).sort((a, b) => b.revenueINR - a.revenueINR),
  };
}
