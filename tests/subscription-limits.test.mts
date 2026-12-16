// Subscriptions phase 2: what Basic can and can't do, checked on the server, against a Pro salon.
import { fail, rolledBack } from './harness.mts';

await rolledBack(async (sql) => {
  const W = '../src/';
  const E = await import(W + 'server/entitlements.ts');
  const ST = await import(W + 'server/staff.ts');
  const OF = await import(W + 'server/offers.ts');
  const POS = await import(W + 'server/pos.ts');
  const L = await import(W + 'server/loyalty.ts');
  const WA = await import(W + 'server/wa.ts');

  const [s1, s2] = await sql`select id from salons where status = 'ACTIVE' order by id limit 2`;
  const BASIC = s1.id,
    PRO = s2.id;
  // BASIC salon: trial long over, paid Basic until 20 days from now. PRO salon: on its trial.
  await sql`update salon_subscriptions set trial_started_at = now() - interval '70 days',
              trial_ends_at = now() - interval '40 days', plan = 'BASIC', billing_cycle = 'MONTHLY',
              paid_until = now() + interval '20 days' where salon_id = ${BASIC}`;
  await sql`update salon_subscriptions set trial_started_at = now(), trial_ends_at = now() + interval '30 days',
              plan = null, billing_cycle = null, paid_until = null where salon_id = ${PRO}`;
  await sql`update salon_members set removed_at = now(), active = false where salon_id in (${BASIC}, ${PRO}) and role <> 'OWNER'`;
  const mkOwner = async (salon: string, phone: string) => {
    const [u] =
      await sql`insert into users (id, phone, name) values (gen_random_uuid(), ${phone}, 'Owner') returning id`;
    await sql`insert into salon_members (salon_id, user_id, role) values (${salon}, ${u.id}, 'OWNER')`;
    return u.id as string;
  };
  const OB = await mkOwner(BASIC, '+919990000401'),
    OP = await mkOwner(PRO, '+919990000402');
  const eb = await E.getEntitlements(BASIC),
    ep = await E.getEntitlements(PRO);
  console.log(
    'basic',
    eb.state,
    eb.access,
    eb.pro,
    eb.rules.maxStaff,
    eb.historyDays,
    '| pro',
    ep.state,
    ep.access,
    ep.pro,
    ep.rules.maxStaff,
    ep.historyDays
  );
  if (eb.pro || eb.access !== 'BASIC' || eb.historyDays !== 7 || !ep.pro || ep.historyDays !== null)
    fail('entitlements');

  // 1) Team: Basic = service staff only, up to 5. Pro = front desk too.
  const pay = { payType: 'COMMISSION', commissionPct: 30, monthlySalary: 0, servesCustomers: true };
  const desk: any = await ST.addStaff(BASIC, OB, {
    ...pay,
    name: 'Desk Person',
    phone: '9876500401',
    role: 'RECEPTION',
    jobTitle: 'Receptionist',
  });
  const added: any[] = [];
  for (let i = 0; i < 6; i++)
    added.push(
      await ST.addStaff(BASIC, OB, {
        ...pay,
        name: `Barber ${i}`,
        phone: `987650041${i}`,
        role: 'STAFF',
        jobTitle: 'Barber',
      })
    );
  const allowance = await ST.teamAllowance(BASIC);
  const firstId = (await sql`select id from users where phone = '+919876500410'`)[0].id;
  const promote: any = await ST.updateStaff(BASIC, OB, firstId, {
    name: 'Barber 0',
    role: 'RECEPTION',
    jobTitle: 'Manager',
    servesCustomers: false,
    payType: 'SALARY',
    commissionPct: 0,
    monthlySalary: 10000,
  });
  const deskPro: any = await ST.addStaff(PRO, OP, {
    ...pay,
    name: 'Pro Desk',
    phone: '9876500420',
    role: 'RECEPTION',
    jobTitle: 'Receptionist',
  });
  console.log(
    'desk on basic:',
    desk.fieldErrors?.role,
    '| added',
    added.map((a) => a.ok).join(','),
    '| 6th:',
    added[5].error,
    '| allowance',
    allowance,
    '| promote:',
    promote.fieldErrors?.role,
    '| desk on pro',
    deskPro.ok
  );
  if (
    desk.ok ||
    !desk.fieldErrors?.role ||
    added.slice(0, 5).some((a) => !a.ok) ||
    added[5].ok ||
    allowance.used !== 5 ||
    allowance.frontDesk ||
    promote.ok ||
    !deskPro.ok
  )
    fail('team rules');

  // 2) Marketing is Pro: actions refuse, offers vanish on Basic.
  const lockedOffers = await E.proOnly(BASIC, 'offers');
  const freeOffers = await E.proOnly(PRO, 'offers');
  for (const s of [BASIC, PRO])
    await sql`insert into offers (salon_id, name, kind, value, starts_on, show_online) values (${s}, 'Ten off', 'PERCENT', 10, current_date - 1, true)`;
  const [lb, lp, pb, pp] = await Promise.all([
    OF.liveOffers(BASIC),
    OF.liveOffers(PRO),
    OF.publicOffers(BASIC),
    OF.publicOffers(PRO),
  ]);
  console.log(
    'offers basic',
    lb.length,
    pb.length,
    '| pro',
    lp.length,
    pp.length,
    '| message:',
    lockedOffers?.error
  );
  if (!lockedOffers || freeOffers || lb.length || pb.length || !lp.length || !pp.length)
    fail('offers');

  // 3) Billing on Basic: no offers, no new packages; old sessions and old points still work; no new points.
  const [svc] =
    await sql`insert into services (salon_id, name, category, price, duration_min) values (${BASIC}, 'Limit cut', 'haircuts', 300, 30) returning id`;
  const [cust] =
    await sql`insert into customers (salon_id, name, phone) values (${BASIC}, 'Loyal Client', '+919876500430') returning id`;
  await L.saveLoyaltyRules(BASIC, OB, {
    enabled: true,
    earnPer100: 10,
    minRedeem: 10,
    maxRedeemPct: 50,
    expiryMonths: 12,
    welcomePoints: 50,
  });
  const gift: any = await L.adjustPoints(BASIC, OB, cust.id, 100, 'Earned during the trial');
  const [pkg] =
    await sql`insert into packages (salon_id, kind, name, price) values (${BASIC}, 'PACKAGE', '3 cuts', 750) returning id`;
  const [hold] =
    await sql`insert into holdings (salon_id, customer_id, package_id, kind, name, price) values (${BASIC}, ${cust.id}, ${pkg.id}, 'PACKAGE', '3 cuts', 750) returning id`;
  await sql`insert into holding_items (holding_id, service_id, name, sessions) values (${hold.id}, ${svc.id}, 'Limit cut', 3)`;
  const [offerB] = await sql`select id from offers where salon_id = ${BASIC}`;
  const staffId = (await sql`select id from users where phone = '+919876500410'`)[0].id;
  const base = { mode: 'WALK_IN', customer: { type: 'EXISTING', id: cust.id }, payments: [] };
  const cut = (o: any = {}) => ({
    kind: 'SERVICE',
    serviceId: svc.id,
    qty: 1,
    unitPrice: 300,
    discount: 0,
    staffId,
    ...o,
  });
  const withOffer: any = await POS.createSale(BASIC, OB, {
    ...base,
    lines: [cut()],
    offerId: offerB.id,
  });
  const sellPkg: any = await POS.createSale(BASIC, OB, {
    mode: 'SELL',
    customer: { type: 'EXISTING', id: cust.id },
    payments: [],
    lines: [{ kind: 'PACKAGE', packageId: pkg.id, qty: 1, unitPrice: 750, discount: 0 }],
  });
  const session: any = await POS.createSale(BASIC, OB, {
    ...base,
    lines: [cut({ holdingId: hold.id, use: 'SESSION' })],
  });
  const points: any = await POS.createSale(BASIC, OB, { ...base, lines: [cut()], pointsToUse: 40 });
  const [bp] = await sql`select points_used, points_earned from bills where id = ${points.billId}`;
  const pos = await POS.getPosData(BASIC);
  console.log(
    'offer:',
    withOffer.error,
    '| sell package:',
    sellPkg.error,
    '| old session',
    session.ok,
    '| points used/earned',
    gift.ok,
    bp,
    '| pos data pro',
    pos.pro,
    'plans',
    pos.plans.length,
    'earn rate',
    pos.loyalty.earnPer100
  );
  if (
    withOffer.ok ||
    sellPkg.ok ||
    !session.ok ||
    !points.ok ||
    bp.points_used !== 40 ||
    bp.points_earned !== 0 ||
    pos.pro ||
    pos.plans.length ||
    pos.loyalty.earnPer100 !== 0
  )
    fail('billing on basic');

  // 4) WhatsApp marketing: plan-expiry messages go out only for the Pro salon.
  for (const [s, o] of [
    [BASIC, OB],
    [PRO, OP],
  ] as const) {
    await WA.setAutomation(s, o, 'PLAN_EXPIRY', true);
    const [c] =
      await sql`insert into customers (salon_id, name, phone) values (${s}, 'Expiring Member', ${s === BASIC ? '+919876500440' : '+919876500441'}) returning id`;
    await sql`insert into holdings (salon_id, customer_id, kind, name, price, expires_at) values (${s}, ${c.id}, 'MEMBERSHIP', 'Gold', 999, now() + interval '5 days')`;
  }
  const d = await WA.runDispatch(new Date(), { send: false });
  const exp =
    await sql`select salon_id from wa_messages where kind = 'PLAN_EXPIRY' and salon_id in (${BASIC}, ${PRO})`;
  console.log(
    'expiry messages',
    exp.map((r: any) => (r.salon_id === BASIC ? 'basic' : 'pro')),
    '| dispatched',
    d.expiries
  );
  if (exp.length !== 1 || exp[0].salon_id !== PRO) fail('whatsapp marketing');

  // 5) History window for reports.
  const floor = E.historyFloor(eb, '2027-01-10');
  const checks = [
    E.clampFrom('2026-12-01', floor),
    E.clampFrom(null, floor),
    E.clampFrom('2027-01-08', floor),
    E.clampFrom('2026-12-01', E.historyFloor(ep, '2027-01-10')),
  ];
  console.log('history floor', floor, checks);
  if (floor !== '2027-01-04' || checks.join() !== '2027-01-04,2027-01-04,2027-01-08,2026-12-01')
    fail('history');
});
