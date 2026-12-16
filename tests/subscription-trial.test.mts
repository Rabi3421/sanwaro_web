// Subscriptions phase 1: the trial clock, paid terms, grace, one trial per salon, approval.
import { fail, rolledBack } from './harness.mts';

await rolledBack(async (sql) => {
  const W = '../src/';
  const P = await import(W + 'lib/plans.ts');
  const SUB = await import(W + 'server/subscription.ts');
  const R = await import(W + 'server/review.ts');
  const A = await import(W + 'server/applications.ts');
  const D = 864e5,
    t0 = Date.parse('2027-01-01T06:30:00Z');
  const trial = {
    trialStartedAt: new Date(t0),
    trialEndsAt: new Date(t0 + 30 * D),
    plan: null,
    billingCycle: null,
    paidUntil: null,
    pendingPlan: null,
  };
  const at = (row: any, d: number) => P.subStatus(row, t0 + d * D);

  // 1) Trial clock: 30 days of Pro, 3 days of grace, then expired.
  const s0 = at(trial, 0),
    s29 = at(trial, 29.5),
    s31 = at(trial, 31),
    s34 = at(trial, 34);
  console.log(
    'day0',
    s0.state,
    s0.access,
    s0.daysLeft,
    '| day29.5',
    s29.state,
    s29.daysLeft,
    P.statusLabel(s29).text,
    '| day31',
    s31.state,
    s31.access,
    s31.graceDaysLeft,
    P.statusLabel(s31).text,
    '| day34',
    s34.state,
    s34.access,
    P.statusLabel(s34).text
  );
  if (
    s0.state !== 'TRIAL' ||
    s0.access !== 'PRO' ||
    s0.daysLeft !== 30 ||
    P.statusLabel(s0).tone !== 'ok'
  )
    fail('trial start');
  if (s29.state !== 'TRIAL' || s29.daysLeft !== 1 || P.statusLabel(s29).tone !== 'warn')
    fail('trial end');
  if (s31.state !== 'GRACE' || s31.access !== 'PRO' || s31.graceDaysLeft !== 2) fail('grace');
  if (s34.state !== 'EXPIRED' || s34.access !== null) fail('expired');
  if (Math.abs(at(trial, 15).used - 0.5) > 0.01) fail('progress');

  // 2) Paid Basic after the trial: active, then grace keeps Basic, then expired.
  const basic = {
    ...trial,
    plan: 'BASIC',
    billingCycle: 'MONTHLY',
    paidUntil: new Date(t0 + 60 * D),
  };
  const b40 = at(basic, 40),
    b61 = at(basic, 61),
    b64 = at(basic, 64);
  console.log(
    'basic day40',
    b40.state,
    b40.access,
    b40.daysLeft,
    P.statusLabel(b40).text,
    '| day61',
    b61.state,
    b61.access,
    '| day64',
    b64.state
  );
  if (b40.state !== 'ACTIVE' || b40.access !== 'BASIC' || b40.daysLeft !== 20) fail('basic active');
  if (b61.state !== 'GRACE' || b61.access !== 'BASIC' || b64.state !== 'EXPIRED')
    fail('basic grace');

  // 3) Paying early keeps the trial (Pro) until day 30; the paid term starts after.
  const early = {
    ...trial,
    plan: 'BASIC',
    billingCycle: 'MONTHLY',
    paidUntil: new Date(t0 + 60 * D),
  };
  const e10 = at(early, 10),
    e35 = at(early, 35);
  if (
    e10.state !== 'TRIAL' ||
    e10.access !== 'PRO' ||
    e35.state !== 'ACTIVE' ||
    e35.access !== 'BASIC'
  )
    fail('early purchase');

  // 4) Every existing salon got a trial from the migration.
  const [{ missing }] =
    await sql`select count(*)::int as missing from salons s where not exists (select 1 from salon_subscriptions x where x.salon_id = s.id)`;
  const [{ ev }] =
    await sql`select count(*)::int as ev from subscription_events where kind = 'TRIAL_STARTED'`;
  console.log('salons without a plan', missing, '| trial events', ev);
  if (missing !== 0 || ev < 1) fail('backfill');

  // 5) A salon with no record gets its trial on first look; startTrial never gives two.
  const [salon] = await sql`select id from salons order by id limit 1`;
  await sql`delete from salon_subscriptions where salon_id = ${salon.id}`;
  const g = await SUB.getSalonPlan(salon.id);
  const again = await SUB.startTrial(sql, salon.id, null);
  const [{ c }] =
    await sql`select count(*)::int as c from salon_subscriptions where salon_id = ${salon.id}`;
  console.log('first look', g.state, g.daysLeft, '| second trial given?', again, c);
  if (g.state !== 'TRIAL' || g.daysLeft !== 30 || again || c !== 1) fail('one trial');

  // 6) Approving an application starts the new salon’s trial.
  const [own] =
    await sql`insert into users (id, phone) values (gen_random_uuid(), '+919990000301') returning id`;
  const [sa] =
    await sql`insert into users (id, phone, name, email, platform_role) values (gen_random_uuid(), '+919990000302', 'Boss', 'boss2@example.com', 'SUPER_ADMIN') returning id, phone, email`;
  const reviewer: any = {
    id: sa.id,
    name: 'Boss',
    phone: sa.phone,
    email: sa.email,
    platformRole: 'SUPER_ADMIN',
  };
  const [ap] =
    await sql`insert into salon_applications (ref_code, status, applicant_user_id, owner_name, owner_email, salon_name, category, gender_type,
      address, city, pincode, lat, lng, opens_at, closes_at, weekly_off, services, submitted_at)
    values ('SAN-PLAN1', 'SUBMITTED', ${own.id}, 'Plan Owner', 'plan.owner@example.com', 'Plan Test Salon', 'BARBER', 'MEN',
      '1 Road', 'Puri', '752001', 19.8, 85.8, '09:00', '21:00', '{}', ${sql.json([{ name: 'Cut', category: 'haircuts', price: 100, durationMin: 20 }])}, now())
    returning id`;
  const res: any = await R.approveApplication(ap.id, reviewer);
  const app = await A.getApplication(ap.id);
  const st = await SUB.getSalonPlan(app.salonId);
  const hist = await SUB.subscriptionHistory(app.salonId);
  console.log(
    'approved',
    res.ok,
    '| new salon',
    st.state,
    st.access,
    st.daysLeft,
    '| history',
    hist.map((h: any) => h.kind + ':' + h.by)
  );
  if (
    !res.ok ||
    st.state !== 'TRIAL' ||
    st.access !== 'PRO' ||
    st.daysLeft !== 30 ||
    hist.length !== 1 ||
    hist[0].by !== 'Boss'
  )
    fail('approval trial');

  // 7) Admin list helper.
  const map = await SUB.salonPlans([app.salonId, salon.id]);
  if (map.size !== 2) fail('salonPlans');
});
