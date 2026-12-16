// Subscriptions phase 4: ended plans, upgrade, moving down, team on Basic, reminders and emails.
import { createHmac } from 'node:crypto';
import { fail, rolledBack } from './harness.mts';

process.env.RAZORPAY_KEY_ID = 'rzp_test_FAKEKEY';
process.env.RAZORPAY_KEY_SECRET = 'test_secret_abc';
const sign = (s: string) => createHmac('sha256', 'test_secret_abc').update(s).digest('hex');
const DAY = 864e5;
let nOrder = 0;
const payments: Record<string, any> = {};
globalThis.fetch = (async (url: string, init: any) => {
  const path = String(url).replace('https://api.razorpay.com/v1', '');
  const json = (b: any) => new Response(JSON.stringify(b), { status: 200 });
  if (path === '/orders') {
    const b = JSON.parse(init.body);
    return json({ id: `order_L${++nOrder}`, amount: b.amount, currency: 'INR', status: 'created' });
  }
  const m = path.match(/^\/payments\/(\w+)$/);
  if (m && payments[m[1]]) return json(payments[m[1]]);
  return new Response('{}', { status: 404 });
}) as any;

await rolledBack(async (sql) => {
  const W = '../src/';
  const P = await import(W + 'lib/plans.ts');
  const SUB = await import(W + 'server/subscription.ts');
  const E = await import(W + 'server/entitlements.ts');
  const ST = await import(W + 'server/staff.ts');
  const PAY = await import(W + 'server/plan-payments.ts');
  const Q = await import(W + 'server/queue.ts');
  const A = await import(W + 'server/appointments.ts');
  const POS = await import(W + 'server/pos.ts');
  const B = await import(W + 'server/booking.ts');
  const R = await import(W + 'server/plan-reminders.ts');

  // 1) Pure rules: upgrade price, moving down, a waiting switch.
  const now = Date.parse('2027-03-01T06:30:00Z');
  const base = {
    trialStartedAt: new Date(now - 60 * DAY),
    trialEndsAt: new Date(now - 30 * DAY),
    pendingPlan: null,
    pendingFrom: null,
  };
  const basic15 = {
    ...base,
    plan: 'BASIC',
    billingCycle: 'MONTHLY',
    paidUntil: new Date(now + 15 * DAY),
  };
  const up = P.upgradeQuote(basic15, now);
  const upTrial = P.upgradeQuote(
    {
      ...basic15,
      trialEndsAt: new Date(now + 20 * DAY),
      trialStartedAt: new Date(now - 10 * DAY),
      paidUntil: new Date(now + 50 * DAY),
    },
    now
  );
  const pro10 = {
    ...base,
    plan: 'PRO',
    billingCycle: 'MONTHLY',
    paidUntil: new Date(now + 10 * DAY),
  };
  const down = P.nextTerm(pro10, 'BASIC', 'MONTHLY', now);
  const waiting = {
    ...pro10,
    pendingPlan: 'BASIC',
    pendingFrom: new Date(now + 10 * DAY),
    paidUntil: new Date(now + 40 * DAY),
  };
  const backToPro = P.nextTerm(waiting, 'PRO', 'MONTHLY', now);
  const moreBasic = P.nextTerm(waiting, 'BASIC', 'MONTHLY', now);
  const proThenBasicPick = P.nextTerm(basic15, 'PRO', 'MONTHLY', now);
  const before = P.subStatus(waiting, now),
    after = P.subStatus(waiting, now + 11 * DAY);
  const d = (iso: string) => Math.round((Date.parse(iso) - now) / DAY);
  console.log('upgrade', up, '| in trial', upTrial.ok && [upTrial.days, upTrial.amount]);
  console.log(
    'down',
    down.ok && [down.kind, d(down.start), d(down.end)],
    '| pro again:',
    !backToPro.ok && backToPro.reason,
    '| more basic',
    moreBasic.ok && [moreBasic.kind, d(moreBasic.start)],
    '| pro over basic',
    proThenBasicPick
  );
  console.log(
    'waiting',
    before.paidPlan,
    before.access,
    before.nextPlan && d(before.nextPlan.from),
    '→ after',
    after.paidPlan,
    after.access,
    after.nextPlan
  );
  if (
    !up.ok ||
    up.days !== 15 ||
    up.amount !== 50 ||
    !upTrial.ok ||
    upTrial.days !== 30 ||
    upTrial.amount !== 100
  )
    fail('upgrade quote');
  if (
    !down.ok ||
    down.kind !== 'DOWNGRADE_SCHEDULED' ||
    d(down.start) !== 10 ||
    d(down.end) !== 40 ||
    backToPro.ok ||
    !moreBasic.ok ||
    moreBasic.kind !== 'RENEWED' ||
    d(moreBasic.start) !== 40 ||
    proThenBasicPick.ok ||
    !(proThenBasicPick as any).upgrade
  )
    fail('move down rules');
  if (
    before.paidPlan !== 'PRO' ||
    before.access !== 'PRO' ||
    !before.nextPlan ||
    after.paidPlan !== 'BASIC' ||
    after.access !== 'BASIC' ||
    after.nextPlan
  )
    fail('waiting switch');

  const salons = (await sql`select id from salons where status = 'ACTIVE' order by id limit 5`).map(
    (r: any) => r.id
  );
  const [X, T, Pp, Rm] = salons;
  let phone = 919990000600;
  const person = async (salon: string, role: string, ageDays = 0, name = 'Person') => {
    const [u] =
      await sql`insert into users (id, phone, name, email) values (gen_random_uuid(), ${'+' + ++phone}, ${name}, ${`p${phone}@example.test`}) returning id`;
    await sql`insert into salon_members (salon_id, user_id, role, serves_customers, created_at) values (${salon}, ${u.id}, ${role}, ${role !== 'RECEPTION'}, now() - make_interval(days => ${ageDays}::int))`;
    return u.id as string;
  };
  const setSub = (
    s: string,
    o: any
  ) => sql`update salon_subscriptions set trial_started_at = ${o.ts}, trial_ends_at = ${o.te}, plan = ${o.plan ?? null},
       billing_cycle = ${o.cycle ?? null}, paid_until = ${o.pu ?? null}, pending_plan = null, pending_from = null, team_access = null where salon_id = ${s}`;
  const ago = (n: number) => new Date(Date.now() - n * DAY),
    ahead = (n: number) => new Date(Date.now() + n * DAY);
  await sql`update salon_members set removed_at = now(), active = false where salon_id = any(${salons}::uuid[]) and role <> 'OWNER'`;

  // 2) An ended plan: no new bookings, walk-ins or sales; customers see no online booking.
  const OX = await person(X, 'OWNER', 0, 'Owner X');
  const stylistX = await person(X, 'STAFF', 3, 'Stylist X');
  await setSub(X, { ts: ago(50), te: ago(20) });
  const ex = await E.getEntitlements(X);
  const [svc] =
    await sql`insert into services (salon_id, name, category, price, duration_min) values (${X}, 'Ended cut', 'haircuts', 200, 30) returning id`;
  const walk: any = await Q.addWalkIn(X, OX, { name: 'Walk In', serviceIds: [svc.id] });
  const book: any = await A.ownerBook(X, OX, {
    customer: { type: 'NEW', name: 'New Client', phone: '9876500601' },
    serviceIds: [svc.id],
    date: '2027-01-01',
    minutes: 600,
    staffId: null,
  });
  const sale: any = await POS.createSale(X, OX, {
    mode: 'WALK_IN',
    customer: { type: 'GUEST' },
    lines: [
      {
        kind: 'SERVICE',
        serviceId: svc.id,
        qty: 1,
        unitPrice: 200,
        discount: 0,
        staffId: stylistX,
      },
    ],
    payments: [],
  });
  const settle: any = await POS.createSale(X, OX, {
    mode: 'SETTLE',
    appointmentId: '00000000-0000-0000-0000-000000000000',
    customer: { type: 'GUEST' },
    lines: [
      {
        kind: 'SERVICE',
        serviceId: svc.id,
        qty: 1,
        unitPrice: 200,
        discount: 0,
        staffId: stylistX,
      },
    ],
    payments: [],
  });
  const stylists = await B.bookableStylists(X);
  const forBooking = await B.salonForBooking(X);
  console.log(
    'ended:',
    ex.state,
    ex.canTakeNew,
    '| walk-in',
    walk.error === E.PLAN_ENDED,
    '| book',
    book.error === E.PLAN_ENDED,
    '| sale',
    sale.error === E.PLAN_ENDED,
    '| settle reaches billing:',
    settle.error,
    '| customers see stylists',
    stylists.length,
    'booking',
    forBooking
  );
  if (
    ex.state !== 'EXPIRED' ||
    ex.canTakeNew ||
    walk.error !== E.PLAN_ENDED ||
    book.error !== E.PLAN_ENDED ||
    sale.error !== E.PLAN_ENDED ||
    settle.error === E.PLAN_ENDED ||
    stylists.length ||
    forBooking
  )
    fail('ended plan');

  // 3) Team on Basic: front desk and staff beyond 5 paused (oldest stay); owner swaps; Pro brings all back.
  await setSub(T, { ts: ago(10), te: ahead(20) });
  const OT = await person(T, 'OWNER', 0, 'Owner T');
  const desk = await person(T, 'RECEPTION', 30, 'Desk');
  const staff: string[] = [];
  for (let i = 0; i < 7; i++) staff.push(await person(T, 'STAFF', 20 - i, `Stylist ${i}`));
  await SUB.getSalonPlan(T); // Pro trial: everyone works
  await setSub(T, { ts: ago(50), te: ago(20), plan: 'BASIC', cycle: 'MONTHLY', pu: ahead(10) });
  await SUB.getSalonPlan(T);
  const team = async () =>
    Object.fromEntries(
      (
        await sql`select user_id, active, plan_paused from salon_members where salon_id = ${T} and role <> 'OWNER'`
      ).map((r: any) => [r.user_id, r.active ? 'on' : r.plan_paused ? 'paused' : 'off'])
    );
  const t1 = await team();
  // same filter as getMemberships (sign-in)
  const deskLogin =
    await sql`select 1 from salon_members m where m.user_id = ${desk} and m.active and m.removed_at is null`;
  const allowance = await ST.teamAllowance(T);
  console.log(
    'basic team',
    staff.map((s) => t1[s]).join(','),
    '| desk',
    t1[desk],
    'can sign in',
    deskLogin.length > 0,
    '| allowance',
    allowance.used,
    allowance.max
  );
  if (
    t1[desk] !== 'paused' ||
    staff.slice(0, 5).some((s) => t1[s] !== 'on') ||
    staff.slice(5).some((s) => t1[s] !== 'paused') ||
    deskLogin.length ||
    allowance.used !== 5
  )
    fail('basic team');
  const tooMany: any = await ST.chooseBasicTeam(T, OT, staff.slice(0, 6));
  const withDesk: any = await ST.chooseBasicTeam(T, OT, [desk]);
  const swap: any = await ST.chooseBasicTeam(T, OT, [
    staff[6],
    staff[5],
    staff[0],
    staff[1],
    staff[2],
  ]);
  const t2 = await team();
  console.log(
    'too many:',
    tooMany.error,
    '| desk:',
    withDesk.error,
    '| swap',
    swap.ok,
    staff.map((s) => t2[s]).join(',')
  );
  if (
    tooMany.ok ||
    withDesk.ok ||
    !swap.ok ||
    [0, 1, 2, 5, 6].some((i) => t2[staff[i]] !== 'on') ||
    [3, 4].some((i) => t2[staff[i]] !== 'paused')
  )
    fail('owner picks');
  await sql`update salon_subscriptions set plan = 'PRO' where salon_id = ${T}`;
  await SUB.getSalonPlan(T);
  const t3 = await team();
  console.log('back on pro', Object.values(t3).join(','));
  if (Object.values(t3).some((v) => v !== 'on')) fail('pro brings everyone back');

  // 4) Upgrade mid-term, then move down at the end of Pro, then the switch happens.
  const OP = await person(Pp, 'OWNER', 0, 'Owner P');
  const deskP = await person(Pp, 'RECEPTION', 5, 'Desk P');
  await setSub(Pp, { ts: ago(50), te: ago(20), plan: 'BASIC', cycle: 'MONTHLY', pu: ahead(15) });
  await SUB.getSalonPlan(Pp); // Basic: desk paused
  const pay = async (start: any, id: string) => {
    payments[id] = {
      id,
      order_id: start.orderId,
      amount: start.amount,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    };
    return PAY.confirmCheckout(Pp, {
      orderId: start.orderId,
      paymentId: id,
      signature: sign(`${start.orderId}|${id}`),
    });
  };
  const u1: any = await PAY.startCheckout(Pp, OP, null, null, 'UPGRADE');
  const r1: any = await pay(u1, 'pay_U1');
  const s1 = await SUB.getSalonPlan(Pp);
  const deskBack = (
    await sql`select active from salon_members where user_id = ${deskP} and salon_id = ${Pp}`
  )[0].active;
  console.log(
    'upgrade ₹',
    u1.amount / 100,
    r1.status,
    '| now',
    s1.state,
    s1.paidPlan,
    'days left',
    s1.daysLeft,
    '| desk back',
    deskBack
  );
  if (
    u1.amount !== 5000 ||
    r1.status !== 'PAID' ||
    s1.paidPlan !== 'PRO' ||
    s1.daysLeft !== 15 ||
    !deskBack
  )
    fail('upgrade');
  const again: any = await PAY.startCheckout(Pp, OP, null, null, 'UPGRADE');
  if (again.ok) fail('no second upgrade');
  const d1: any = await PAY.startCheckout(Pp, OP, 'BASIC', 'MONTHLY');
  const r2: any = await pay(d1, 'pay_D1');
  const s2 = await SUB.getSalonPlan(Pp);
  console.log(
    'move down',
    r2.status,
    '| now',
    s2.paidPlan,
    s2.access,
    'next',
    s2.nextPlan?.plan,
    Math.round((Date.parse(s2.nextPlan!.from) - Date.now()) / DAY),
    '| ends in',
    s2.daysLeft
  );
  if (
    r2.status !== 'PAID' ||
    s2.paidPlan !== 'PRO' ||
    s2.nextPlan?.plan !== 'BASIC' ||
    s2.daysLeft !== 45
  )
    fail('move down');
  // 16 days later
  await sql`update salon_subscriptions set trial_started_at = trial_started_at - interval '16 days', trial_ends_at = trial_ends_at - interval '16 days',
              paid_until = paid_until - interval '16 days', pending_from = pending_from - interval '16 days' where salon_id = ${Pp}`;
  const s3 = await SUB.getSalonPlan(Pp);
  const [row3] =
    await sql`select plan, pending_plan from salon_subscriptions where salon_id = ${Pp}`;
  const deskAfter = (
    await sql`select active, plan_paused from salon_members where user_id = ${deskP} and salon_id = ${Pp}`
  )[0];
  const evs = (
    await sql`select kind from subscription_events where salon_id = ${Pp} and created_at > now() - interval '1 minute' order by created_at, kind`
  ).map((r: any) => r.kind);
  const mails = (await sql`select kind from email_log where kind = 'PLAN_PAID' and user_id = ${OP}`)
    .length;
  console.log(
    'after switch',
    s3.state,
    s3.paidPlan,
    row3,
    '| desk',
    deskAfter,
    '| events',
    evs,
    '| paid emails',
    mails
  );
  if (
    s3.paidPlan !== 'BASIC' ||
    row3.plan !== 'BASIC' ||
    row3.pending_plan ||
    deskAfter.active ||
    !deskAfter.plan_paused ||
    !evs.includes('UPGRADED') ||
    !evs.includes('DOWNGRADE_SCHEDULED') ||
    !evs.includes('DOWNGRADED') ||
    mails !== 2
  )
    fail('switch happens');

  // 5) Reminders: once per term, the latest one only; grace and ended notices.
  const OR = await person(Rm, 'OWNER', 0, 'Owner R');
  await setSub(Rm, { ts: ago(28), te: new Date(Date.now() + 2 * DAY - 3600e3) });
  const run1 = await R.runPlanReminders(Date.now(), { send: true });
  const run2 = await R.runPlanReminders(Date.now(), { send: true });
  const mine = (r: any) => r.notices.filter((n: string) => n.startsWith(Rm));
  const kinds1 = (
    await sql`select kind from subscription_notices where salon_id = ${Rm} order by kind`
  ).map((r: any) => r.kind);
  const emails = await sql`select subject, text_body from email_log where user_id = ${OR}`;
  await setSub(Rm, { ts: ago(31), te: ago(1) });
  const run3 = await R.runPlanReminders(Date.now(), { send: true });
  await setSub(Rm, { ts: ago(40), te: ago(5) });
  const run4 = await R.runPlanReminders(Date.now(), { send: true });
  console.log(
    'reminders',
    mine(run1),
    mine(run2),
    kinds1,
    '| email:',
    emails.map((e: any) => e.subject),
    '| grace',
    mine(run3),
    '| ended',
    mine(run4)
  );
  if (
    mine(run1).join() !== `${Rm}:ENDS_3` ||
    mine(run2).length ||
    kinds1.join() !== 'ENDS_3,ENDS_7' ||
    emails.length !== 1 ||
    !/2 days left/.test(emails[0].subject) ||
    mine(run3).join() !== `${Rm}:GRACE` ||
    mine(run4).join() !== `${Rm}:EXPIRED`
  )
    fail('reminders');
});
