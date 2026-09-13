import type { Booking, BookingSource, BookingStatus, StaffMember, Weekday } from '@/types/partner';
import { addDays, fromMinutes, toMinutes, weekdayOf } from '@/lib/dates';
import { createRandom, type Random } from './random';
import { mockSalon } from './salon';
import { mockStaff } from './staff';
import { mockServices, serviceDemand } from './services';
import { customerVisitWeight, mockCustomers, NEW_TODAY_CUSTOMER_IDS } from './customers';

/** History and look-ahead generated around "today". */
export const PAST_DAYS = 84;
export const FUTURE_DAYS = 14;

const SLOT_STEP = 15;
const LUNCH = { start: toMinutes('14:00'), end: toMinutes('14:45') };

interface PinnedBooking {
  customerId: string;
  serviceId: string;
  startTime: string;
  /** First staff member who works today and is free gets the booking. */
  staffPreference: string[];
  status: BookingStatus;
  note?: string;
}

/** Hand-written appointments that anchor today's schedule. */
const pinnedToday: PinnedBooking[] = [
  {
    customerId: 'cu-001',
    serviceId: 'sv-global-colour',
    startTime: '10:30',
    staffPreference: ['st-aarav', 'st-sneha'],
    status: 'confirmed',
    note: 'Wants a soft brown shade — patch test done last week.',
  },
  {
    customerId: 'cu-002',
    serviceId: 'sv-cut-beard-combo',
    startTime: '11:00',
    staffPreference: ['st-rohit', 'st-aarav'],
    status: 'confirmed',
  },
  {
    customerId: 'cu-003',
    serviceId: 'sv-hydra-facial',
    startTime: '12:00',
    staffPreference: ['st-ananya'],
    status: 'confirmed',
  },
  {
    customerId: 'cu-008',
    serviceId: 'sv-mens-haircut',
    startTime: '13:00',
    staffPreference: ['st-rohit', 'st-aarav'],
    status: 'requested',
  },
  {
    customerId: 'cu-007',
    serviceId: 'sv-party-makeup',
    startTime: '16:00',
    staffPreference: ['st-meera'],
    status: 'confirmed',
    note: 'Evening reception — prefers a natural look.',
  },
  {
    customerId: 'cu-009',
    serviceId: 'sv-manicure',
    startTime: '17:30',
    staffPreference: ['st-ananya'],
    status: 'requested',
  },
  {
    customerId: NEW_TODAY_CUSTOMER_IDS[0],
    serviceId: 'sv-cleanup',
    startTime: '15:00',
    staffPreference: ['st-ananya'],
    status: 'confirmed',
    note: 'First visit.',
  },
  {
    customerId: NEW_TODAY_CUSTOMER_IDS[1],
    serviceId: 'sv-mens-haircut',
    startTime: '18:00',
    staffPreference: ['st-rohit', 'st-aarav'],
    status: 'confirmed',
    note: 'First visit.',
  },
];

export function isStaffWorking(staff: StaffMember, weekday: Weekday, dayOffset: number): boolean {
  return (
    staff.status !== 'inactive' &&
    staff.workingDays.includes(weekday) &&
    !staff.timeOff.some((off) => dayOffset >= off.startOffset && dayOffset <= off.endOffset)
  );
}

const roundUp = (minutes: number) => Math.ceil(minutes / SLOT_STEP) * SLOT_STEP;

/** Chance that a free half-hour gets booked. Weekends are busier; the future fills up gradually. */
function fillRate(weekday: Weekday, dayOffset: number): number {
  const base = weekday === 'sat' || weekday === 'sun' ? 0.32 : weekday === 'fri' ? 0.26 : 0.2;
  if (dayOffset <= 0) return base;
  return Math.max(0.08, base * (1 - dayOffset / (FUTURE_DAYS + 3)));
}

function pickStatus(rng: Random, dayOffset: number): BookingStatus {
  const roll = rng.next();
  if (dayOffset < 0) return roll < 0.86 ? 'completed' : roll < 0.95 ? 'cancelled' : 'no-show';
  if (dayOffset === 0) return roll < 0.85 ? 'confirmed' : 'requested';
  return roll < 0.72 ? 'confirmed' : roll < 0.94 ? 'requested' : 'cancelled';
}

function pickSource(rng: Random, dayOffset: number): BookingSource {
  const roll = rng.next();
  if (dayOffset > 0) return roll < 0.85 ? 'app' : 'phone';
  return roll < 0.7 ? 'app' : roll < 0.88 ? 'walk-in' : 'phone';
}

const indexedCustomers = mockCustomers.map((customer, index) => ({ customer, index }));

function pickCustomer(rng: Random, dayOffset: number): string {
  const eligible = indexedCustomers.filter(({ customer }) => dayOffset >= customer.customerSince);
  return rng.weighted(eligible, ({ index }) => customerVisitWeight(index)).customer.id;
}

/**
 * Deterministic bookings from PAST_DAYS ago to FUTURE_DAYS ahead of `today`.
 * Respects salon hours, staff working days, time off and a lunch break.
 */
export function generateBookings(today: Date): Booking[] {
  const rng = createRandom(0x5a17a0);
  const serviceById = new Map(mockServices.map((service) => [service.id, service]));
  const bookings: Booking[] = [];
  let sequence = 10_000;

  const push = (draft: Omit<Booking, 'id' | 'reference'>) => {
    sequence += 1;
    bookings.push({ id: `bk-${sequence}`, reference: `SNW-${sequence + 20_000}`, ...draft });
  };

  for (let dayOffset = -PAST_DAYS; dayOffset <= FUTURE_DAYS; dayOffset++) {
    const weekday = weekdayOf(addDays(today, dayOffset));
    const hours = mockSalon.openingHours.find((day) => day.day === weekday);
    if (!hours?.isOpen) continue;

    const working = mockStaff.filter((staff) => isStaffWorking(staff, weekday, dayOffset));
    const taken = new Map<string, Array<[number, number]>>(working.map((s) => [s.id, []]));
    const fill = fillRate(weekday, dayOffset);

    if (dayOffset === 0) {
      for (const pin of pinnedToday) {
        const service = serviceById.get(pin.serviceId);
        if (!service) continue;
        const start = toMinutes(pin.startTime);
        const end = start + service.durationMin;
        const staffId = pin.staffPreference.find(
          (id) =>
            service.staffIds.includes(id) &&
            taken.get(id)?.every(([s, e]) => end <= s || start >= e)
        );
        if (!staffId) continue;
        taken.get(staffId)?.push([start, end]);
        push({
          customerId: pin.customerId,
          serviceId: service.id,
          staffId,
          dayOffset,
          startTime: pin.startTime,
          durationMin: service.durationMin,
          amountINR: service.priceINR,
          status: pin.status,
          source: 'app',
          createdDayOffset: -2,
          note: pin.note,
        });
      }
    }

    for (const staff of working) {
      const services = mockServices.filter(
        (service) => service.status === 'active' && service.staffIds.includes(staff.id)
      );
      const slots = taken.get(staff.id);
      if (services.length === 0 || !slots) continue;

      const dayStart = Math.max(toMinutes(hours.open), toMinutes(staff.shift.start));
      const dayEnd = Math.min(toMinutes(hours.close), toMinutes(staff.shift.end));
      let cursor = dayStart;

      while (cursor + SLOT_STEP <= dayEnd) {
        const occupied = slots.find(([s, e]) => cursor >= s && cursor < e);
        if (occupied) {
          cursor = roundUp(occupied[1]);
          continue;
        }
        if (cursor >= LUNCH.start && cursor < LUNCH.end) {
          cursor = LUNCH.end;
          continue;
        }
        if (!rng.chance(fill)) {
          cursor += 30;
          continue;
        }

        const service = rng.weighted(services, (s) => serviceDemand[s.id] ?? 1);
        const end = cursor + service.durationMin;
        const clashes =
          end > dayEnd ||
          (cursor < LUNCH.end && end > LUNCH.start) ||
          slots.some(([s, e]) => cursor < e && end > s);
        if (clashes) {
          cursor += SLOT_STEP;
          continue;
        }

        slots.push([cursor, end]);
        const source = pickSource(rng, dayOffset);
        push({
          customerId: pickCustomer(rng, dayOffset),
          serviceId: service.id,
          staffId: staff.id,
          dayOffset,
          startTime: fromMinutes(cursor),
          durationMin: service.durationMin,
          amountINR: service.priceINR,
          status: pickStatus(rng, dayOffset),
          source,
          createdDayOffset: source === 'walk-in' ? dayOffset : dayOffset - rng.int(0, 6),
        });
        cursor = roundUp(end) + rng.pick([0, 0, 15, 30]);
      }
    }
  }

  return bookings.sort(
    (a, b) => a.dayOffset - b.dayOffset || toMinutes(a.startTime) - toMinutes(b.startTime)
  );
}
