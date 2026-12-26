// Salon A must not be able to read or change anything of salon B, whatever ids it sends.
// Every call below is made as salon A's owner with ids that belong to salon B.
import { check, customer, done, salon, sql } from './live.mts';

const S = '../src/server/';
const [POS, BILL, Q, PR, M, C, O, PK, L, R, SC, PAY, PORTAL, ST, A, B, WA, IN] = await Promise.all(
  [
    'pos',
    'billing',
    'queue',
    'products',
    'menu',
    'customers',
    'offers',
    'packages',
    'loyalty',
    'reviews',
    'schedule',
    'pay',
    'staff-portal',
    'staff',
    'appointments',
    'booking',
    'wa',
    'inbox',
  ].map((f) => import(`${S}${f}.ts`) as Promise<any>)
);
const { addDays, istToday } = await import('../src/lib/slots.ts');
const a = await salon(1);
const b = await salon(2);
const me = a.owner;
const today = istToday();
const day = addDays(today, 2);
const must = (what: string, r: any) => {
  if (!r?.ok) throw new Error(`setup: ${what}: ${JSON.stringify(r)}`);
  return r;
};
const one = async (q: any) => (await q)[0].id as string;

// ---- give salon B one of everything ----
const person = await customer(900);
const booking = must(
  'booking',
  await B.createBooking(person, {
    salonId: b.id,
    serviceIds: [b.haircut],
    staffId: b.ravi,
    date: day,
    minutes: 660,
  })
).id;
const todays = await one(sql`
  insert into appointments (salon_id, customer_id, staff_id, starts_at, ends_at, status, source, service_date, duration_min, price_inr)
  select ${b.id}, customer_id, ${b.sonu}, now(), now() + interval '30 minutes', 'BOOKED', 'APP', ${today}::date, 30, 200
  from appointments where id = ${booking} returning id`);
const client = await one(sql`select customer_id as id from appointments where id = ${booking}`);
const walkIn = (name: string) =>
  Q.addWalkIn(b.id, b.owner, { name, phone: '', serviceIds: [b.shave], staffId: null });
const waiting = must('waiting', await walkIn('W')).id;
const serving = must('serving', await walkIn('S')).id;
must('start', await Q.startService(b.id, b.owner, serving, b.ravi));
const finished = must('finished', await walkIn('F')).id;
must('start 2', await Q.startService(b.id, b.owner, finished, b.sonu));
must('finish', await Q.finishService(b.id, b.owner, finished));
const productInput = {
  name: 'Wax',
  brand: '',
  category: '',
  use: 'RETAIL',
  unit: 'pcs',
  price: 100,
  mrp: null,
  cost: null,
  reorderLevel: 0,
  openingStock: 9,
  sku: '',
  barcode: '',
};
must('product', await PR.addProduct(b.id, b.owner, productInput));
const product = await one(sql`select id from products where salon_id = ${b.id}`);
const offerInput = {
  name: 'Ten',
  description: '',
  code: '',
  kind: 'PERCENT',
  value: 10,
  minBill: 0,
  appliesTo: 'ALL',
  serviceIds: [],
  startsOn: today,
  endsOn: null,
  newClientsOnly: false,
  showOnline: false,
  maxDiscount: null,
  usageLimit: null,
  perClientLimit: null,
};
const offer = await one(
  sql`insert into offers (salon_id, name, kind, value, starts_on) values (${b.id}, 'Ten off', 'PERCENT', 10, current_date) returning id`
);
const plan = await one(
  sql`insert into packages (salon_id, kind, name, price, validity_days) values (${b.id}, 'PACKAGE', 'Five cuts', 900, 90) returning id`
);
await sql`insert into package_items (package_id, service_id, sessions) values (${plan}, ${b.haircut}, 5)`;
const packSale = must(
  'sale',
  await POS.createSale(b.id, b.owner, {
    mode: 'WALK_IN',
    customer: { type: 'EXISTING', id: client },
    lines: [
      { kind: 'SERVICE', serviceId: b.haircut, qty: 1, unitPrice: 200, staffId: b.ravi },
      { kind: 'PACKAGE', packageId: plan, qty: 1, unitPrice: 900, staffId: null },
    ],
  })
);
const holding = await one(sql`select id from holdings where salon_id = ${b.id}`);
const review = await one(
  sql`insert into reviews (salon_id, customer_id, bill_id, rating, body) values (${b.id}, ${client}, ${packSale.billId}, 5, 'Good') returning id`
);
const timeOff = {
  from: addDays(today, 5),
  to: addDays(today, 5),
  allDay: true,
  kind: 'LEAVE',
  note: '',
};
const off = await one(
  sql`insert into staff_time_off (salon_id, user_id, starts_at, ends_at, requested_by) values (${b.id}, ${b.ravi}, now() + interval '5 days', now() + interval '6 days', ${b.ravi}) returning id`
);
const month = today.slice(0, 7);
const payoutInput = { staffId: b.ravi, month, kind: 'ADVANCE', amount: 50, mode: 'CASH', note: '' };
must('payout', await PAY.recordPayout(b.id, b.owner, payoutInput));
const payout = await one(sql`select id from staff_payouts where salon_id = ${b.id}`);
const thread = await one(
  sql`insert into wa_threads (salon_id, customer_id, phone) values (${b.id}, ${client}, ${person.phone}) returning id`
);
const template = await one(sql`select id from wa_templates limit 1`);
const ownTemplate = await one(
  sql`insert into wa_templates (salon_id, name, label, category, body) values (${b.id}, 'b_own', 'B own', 'MARKETING', 'Hi') returning id`
);

// ---- salon A tries to change it ----
const moving = { date: day, minutes: 900, staffId: null, notify: false };
const cut = { kind: 'SERVICE', serviceId: a.haircut, qty: 1, unitPrice: 200, staffId: null };
const sale = (over: object) =>
  POS.createSale(a.id, me, { mode: 'WALK_IN', customer: { type: 'GUEST' }, lines: [cut], ...over });
const svc = {
  name: 'Taken',
  categoryId: a.category,
  price: 1,
  mrp: null,
  durationMin: 15,
  photoId: null,
  commission: { kind: 'STAFF' },
};
const staffInput = {
  name: 'Taken',
  role: 'STAFF',
  jobTitle: 'Barber',
  servesCustomers: true,
  payType: 'COMMISSION',
  commissionPct: 1,
  monthlySalary: 0,
};
const v = { salonId: a.id, userId: a.desk, role: 'RECEPTION' as const };
const changes: Record<string, () => Promise<any>> = {
  'move a booking': () => A.moveBooking(a.id, me, booking, moving),
  'check in a booking': () => A.checkInBooking(a.id, me, todays),
  'cancel a booking': () => A.cancelBooking(a.id, me, booking, true),
  'mark a no-show': () => A.markNoShow(a.id, me, todays),
  'book for their client': () =>
    A.ownerBook(a.id, me, {
      customer: { type: 'EXISTING', id: client },
      serviceIds: [a.haircut],
      staffId: null,
      date: day,
      minutes: 900,
      note: '',
      notify: false,
    }),
  'book their service': () =>
    A.ownerBook(a.id, me, {
      customer: { type: 'NEW', name: 'Zed', phone: '9000012345' },
      serviceIds: [b.haircut],
      staffId: null,
      date: day,
      minutes: 900,
      note: '',
      notify: false,
    }),
  'book their barber': () =>
    A.ownerBook(a.id, me, {
      customer: { type: 'NEW', name: 'Zed', phone: '9000012345' },
      serviceIds: [a.haircut],
      staffId: b.ravi,
      date: day,
      minutes: 900,
      note: '',
      notify: false,
    }),
  'walk-in with their barber': () =>
    Q.addWalkIn(a.id, me, { name: 'Z', phone: '', serviceIds: [a.haircut], staffId: b.ravi }),
  'walk-in with their service': () =>
    Q.addWalkIn(a.id, me, { name: 'Z', phone: '', serviceIds: [b.haircut], staffId: null }),
  'start their customer': () => Q.startService(a.id, me, waiting, a.ravi),
  'start with their barber': () => Q.startService(a.id, me, waiting, b.sonu),
  'call next for their barber': () => Q.callNext(a.id, me, b.sonu),
  'call next takes only own queue': () => Q.callNext(a.id, me, a.ravi),
  'finish their customer': () => Q.finishService(a.id, me, serving),
  'remove from their queue': () => Q.closeEntry(a.id, me, waiting, 'CANCELLED'),
  'reopen their visit': () => Q.reopenEntry(a.id, me, finished),
  'bill their visit': () => sale({ mode: 'SETTLE', appointmentId: finished }),
  'bill their client': () => sale({ customer: { type: 'EXISTING', id: client } }),
  'sell their service': () => sale({ lines: [{ ...cut, serviceId: b.haircut }] }),
  'sell their product': () =>
    sale({
      mode: 'SELL',
      lines: [{ kind: 'ITEM', productId: product, qty: 1, unitPrice: 100, staffId: null }],
    }),
  'sell their package': () =>
    sale({
      lines: [cut, { kind: 'PACKAGE', packageId: plan, qty: 1, unitPrice: 900, staffId: null }],
    }),
  'use their offer': () => sale({ offerId: offer }),
  'use a session from their package': () =>
    sale({ lines: [{ ...cut, holdingId: holding, use: 'SESSION' }] }),
  'pay commission to their barber': () => sale({ lines: [{ ...cut, staffId: b.ravi }] }),
  'collect on their bill': () =>
    POS.addPayment(a.id, me, { billId: packSale.billId, mode: 'CASH', amount: 1 }),
  'void their bill': () => BILL.voidBill(a.id, me, packSale.billId, 'Not mine'),
  'edit a product': () => PR.updateProduct(a.id, me, product, productInput),
  'hide a product': () => PR.setProductActive(a.id, me, product, false),
  'delete a product': () => PR.deleteProduct(a.id, me, product),
  'move stock': () =>
    PR.moveStock(a.id, me, { productId: product, action: 'DAMAGED', qty: 1, note: '' }),
  'edit a category': () =>
    M.updateCategory(a.id, me, b.category, {
      name: 'Taken',
      parentId: null,
      type: 'haircuts',
      photoId: null,
    }),
  'delete a category': () => M.deleteCategory(a.id, me, b.category),
  'reorder a category': () => M.moveCategory(a.id, b.category, 'up'),
  'edit a service': () => M.updateService(a.id, me, b.haircut, svc),
  'add to their category': () => M.addService(a.id, me, { ...svc, categoryId: b.category }),
  'hide a service': () => M.setServiceActive(a.id, me, b.haircut, false),
  'delete a service': () => M.deleteService(a.id, me, b.shave),
  'edit a client': () => C.updateCustomer(a.id, me, client, { name: 'Taken', notes: 'x' }),
  'block a client': () => C.setCustomerBlocked(a.id, me, client, true, 'because'),
  'edit an offer': () => O.saveOffer(a.id, me, offer, offerInput),
  'stop an offer': () => O.setOfferActive(a.id, me, offer, false),
  'delete an offer': () => O.deleteOffer(a.id, me, offer),
  'edit a package': () =>
    PK.savePlan(a.id, me, plan, {
      kind: 'PACKAGE',
      name: 'Taken',
      description: '',
      price: 1,
      validityDays: 30,
      serviceDiscountPct: 0,
      productDiscountPct: 0,
      priorityBooking: false,
      items: [{ serviceId: a.haircut, sessions: 1 }],
    }),
  'stop a package': () => PK.setPlanActive(a.id, me, plan, false),
  'delete a package': () => PK.deletePlan(a.id, me, plan),
  'give points': () => L.adjustPoints(a.id, me, client, 100, 'Free points'),
  'reply to a review': () => R.replyToReview(a.id, me, review, 'Thanks a lot'),
  'change hours': () => SC.saveHours(a.id, me, b.ravi, { custom: true, days: [] }),
  'add time off': () => SC.addTimeOff(a.id, me, b.ravi, timeOff),
  'ask for time off as their barber': () => SC.requestTimeOff(a.id, b.ravi, timeOff),
  'approve time off': () => SC.decideTimeOff(a.id, me, off, true, ''),
  'cancel time off': () => SC.cancelTimeOff(a.id, me, off, true),
  'pay their barber': () => PAY.recordPayout(a.id, me, payoutInput),
  'void a payout': () => PAY.voidPayout(a.id, me, payout),
  'edit a team member': () => ST.updateStaff(a.id, me, b.ravi, staffInput),
  'reset a PIN': () => ST.resetPin(a.id, me, b.ravi),
  'remove a team member': () => ST.removeStaff(a.id, me, b.ravi),
  'invite a team member': () => ST.inviteStaff(a.id, me, b.ravi, 'taken@example.com'),
  'write a client note': () => PORTAL.saveStaffClientNote(v, client, 'Taken'),
  'opt a client out': () => WA.setClientOptOut(a.id, me, client, true),
  'delete a message template': () => WA.deleteTemplate(a.id, me, ownTemplate),
  'submit a message template': () => WA.submitTemplate(a.id, me, ownTemplate),
  'close a chat': () => IN.setThreadDone(a.id, thread, true),
  'reply in a chat': () => IN.replyText(a.id, me, thread, 'Hello'),
  'reply with a template': () => IN.replyTemplate(a.id, me, thread, template),
  'mark a chat read': () => IN.markThreadRead(a.id, thread),
  'open a chat with a client': () => IN.threadForClient(a.id, me, client),
};
// Logs and counters may change; nothing else may.
const tables = (
  await sql`select relname as t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
            and relname not in ('audit_log', 'rate_limits', 'schema_migrations', 'spatial_ref_sys') order by 1`
).map((r: any) => r.t);
const snapshot = async () =>
  Object.fromEntries(
    await Promise.all(
      tables.map(async (t: string) => {
        const [r] = await sql.unsafe(
          `select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h from "${t}" x`
        );
        return [t, r.h];
      })
    )
  );
await (await import('../src/server/entitlements.ts')).getEntitlements(a.id); // A's own plan row settles
let before: any = await snapshot();
for (const [what, run] of Object.entries(changes)) {
  let r: any;
  try {
    r = await run();
  } catch (e) {
    // The database itself refusing a mix of two salons is fine too.
    r = (e as any).code === '23503' ? { ok: false } : { threw: (e as Error).message };
  }
  const after: any = await snapshot();
  const changed = tables.filter((t: string) => before[t] !== after[t]);
  check(`change: ${what}`, changed.length === 0 && !r?.threw && r?.ok !== true, { changed, r });
  before = after;
}

// ---- salon A tries to read it ----
const empty = (r: any) => r == null || r.ok === false || (Array.isArray(r) && !r.length);
const reads: Record<string, () => Promise<any>> = {
  'client card': () => C.getCustomer(a.id, client),
  'client card (staff)': () => PORTAL.staffClientCard(v, client),
  wallet: () => PK.customerWallet(a.id, client),
  holdings: () => PK.customerHoldings(a.id, client),
  'stock history': () => PR.listMoves(a.id, product),
  chat: () => IN.getThread(a.id, thread),
  'their barber’s free times': () => A.ownerSlots(a.id, day, [a.haircut], b.ravi),
  'their service’s free times': () => A.ownerSlots(a.id, day, [b.haircut], null),
  'team hours': () => SC.teamHours(a.id, b.ravi),
};
for (const [what, run] of Object.entries(reads)) {
  let r: any;
  try {
    r = await run();
  } catch (e) {
    r = [{ threw: (e as Error).message }];
  }
  check(`read: ${what}`, empty(r), r);
}
const pay = JSON.stringify(
  await PAY.getStaffPay(a.id, b.ravi, month).catch((e: Error) => ({ error: e.message }))
);
check('read: pay', !pay.includes('"amount":50') && !pay.includes('Ravi'), pay);
await done();
