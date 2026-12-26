// Booking: one slot, many people; cancelling; what an ended plan stops.
import { check, customer, done, endPlan, salon, sql } from './live.mts';

const B = await import('../src/server/booking.ts');
const A = await import('../src/server/appointments.ts');
const { addDays, istToday } = await import('../src/lib/slots.ts');
const s = await salon(1);
const day = addDays(istToday(), 2);
const ask = (over: object = {}) => ({
  salonId: s.id,
  serviceIds: [s.haircut],
  staffId: s.ravi,
  date: day,
  minutes: 11 * 60,
  ...over,
});
const people = await Promise.all(Array.from({ length: 50 }, (_, i) => customer(i)));

const same: any[] = await Promise.all(people.map((p) => B.createBooking(p, ask())));
check('50 people, one barber, one time: exactly 1 booking', same.filter((r) => r.ok).length === 1);
check(
  'the others are asked to pick another time',
  same.filter((r) => /another time/.test(r.error)).length === 49
);
const any: any[] = await Promise.all(
  people.map((p) => B.createBooking(p, ask({ staffId: null, minutes: 14 * 60 })))
);
check(
  'any barber: 2 barbers, exactly 2 bookings',
  any.filter((r) => r.ok).length === 2,
  any.filter((r) => r.ok).length
);
const half: any = await B.createBooking(people[40], ask({ minutes: 11 * 60 + 15 }));
check('a time that overlaps is refused', !half.ok);
const next: any = await B.createBooking(people[41], ask({ minutes: 11 * 60 + 30 }));
check('back to back is fine', next.ok, next);
check(
  'before opening is refused',
  !(await B.createBooking(people[42], ask({ minutes: 8 * 60 }))).ok
);
check(
  'staff can’t book their own salon',
  !(
    await B.createBooking(
      { id: s.ravi, name: 'Ravi', phone: '+918000010001' } as any,
      ask({ minutes: 960 })
    )
  ).ok
);

const winner = people[same.findIndex((r) => r.ok)];
const id = same.find((r) => r.ok).id;
const other = people.find((p) => p !== winner && p !== people[41])!;
check('a stranger can’t see the booking', (await B.getMyBooking(other, id)) === null);
check('a stranger can’t cancel it', !(await B.cancelMyBooking(other, id)).ok);
const clash: any = await A.moveBooking(s.id, s.owner, id, {
  date: day,
  minutes: 11 * 60 + 30,
  staffId: s.ravi,
  notify: false,
});
const [kept] =
  await sql`select status, (starts_at at time zone 'Asia/Kolkata')::time::text as t from appointments where id = ${id}`;
check(
  'a failed move keeps the old time',
  !clash.ok && kept.status === 'BOOKED' && kept.t === '11:00:00',
  kept
);
check('the customer can cancel', (await B.cancelMyBooking(winner, id)).ok);
check('the freed time can be booked again', (await B.createBooking(people[43], ask())).ok);

// Plan ended: nothing new, but bookings already made can still be handled.
await endPlan(s.id);
check(
  'no new bookings after the plan ends',
  !(await B.createBooking(people[44], ask({ minutes: 17 * 60 }))).ok
);
let res: any;
try {
  res = await A.cancelBooking(s.id, s.owner, next.id, true);
} catch (e) {
  res = { ok: false, threw: (e as Error).message };
}
check('the salon can cancel and tell the client after the plan ends', res.ok, res);
await done();
