// Subscriptions phase 5: super admin controls (extend trial, free time, end plan, refunds,
// payments held for review) and the overview.
import { fail, rolledBack } from './harness.mts';

const DAY = 864e5;

await rolledBack(async (sql) => {
  const W = '../src/';
  const AP = await import(W + 'server/admin-plans.ts');
  const SUB = await import(W + 'server/subscription.ts');

  const salons = (await sql`select id from salons where status = 'ACTIVE' order by id limit 6`).map(
    (r: any) => r.id
  );
  const [A, Bx, C, D, F] = salons;
  const [admin] =
    await sql`insert into users (id, phone, name, platform_role) values (gen_random_uuid(), '+919990000701', 'Root', 'SUPER_ADMIN') returning id`;
  const [exec] =
    await sql`insert into users (id, phone, name, platform_role) values (gen_random_uuid(), '+919990000702', 'Exec', 'EXECUTIVE') returning id`;
  const actor: any = { id: admin.id, platformRole: 'SUPER_ADMIN' };
  const execActor: any = { id: exec.id, platformRole: 'EXECUTIVE' };
  const [owner] =
    await sql`insert into users (id, phone, name, email) values (gen_random_uuid(), '+919990000703', 'Owner A', 'ownera@example.test') returning id`;
  await sql`insert into salon_members (salon_id, user_id, role) values (${A}, ${owner.id}, 'OWNER')`;
  const set = (
    s: string,
    o: any
  ) => sql`update salon_subscriptions set trial_started_at = ${o.ts}, trial_ends_at = ${o.te}, plan = ${o.plan ?? null},
     billing_cycle = ${o.cycle ?? null}, paid_until = ${o.pu ?? null}, pending_plan = null, pending_from = null, team_access = null where salon_id = ${s}`;
  const ago = (n: number) => new Date(Date.now() - n * DAY),
    ahead = (n: number) => new Date(Date.now() + n * DAY);
  const days = (iso: string | Date | null) =>
    iso ? Math.round((new Date(iso).getTime() - Date.now()) / DAY) : null;
  const plan = (s: string) => SUB.getSalonPlan(s);
  const why = 'Owner asked on a call';

  // 1) Only super admins; a reason is required.
  const byExec: any = await AP.extendTrial(execActor, A, 10, why);
  const noReason: any = await AP.extendTrial(actor, A, 10, 'ok');
  const tooLong: any = await AP.extendTrial(actor, A, 200, why);
  console.log('exec:', byExec.error, '| reason:', noReason.error, '| days:', tooLong.error);
  if (byExec.ok || noReason.ok || tooLong.ok) fail('guards');

  // 2) Extend a trial (running, and one that already ended).
  await set(A, { ts: ago(25), te: ahead(5) });
  const e1: any = await AP.extendTrial(actor, A, 10, why);
  const pA = await plan(A);
  await set(Bx, { ts: ago(40), te: ago(10) });
  const e2: any = await AP.extendTrial(actor, Bx, 7, why);
  const pB = await plan(Bx);
  await set(C, { ts: ago(40), te: ago(10), plan: 'BASIC', cycle: 'MONTHLY', pu: ahead(15) });
  const e3: any = await AP.extendTrial(actor, C, 7, why);
  const gift =
    await sql`select subject from email_log where user_id = ${owner.id} and kind = 'PLAN_GIFT'`;
  const audits = await sql`select action from audit_log where actor_id = ${admin.id}`;
  console.log(
    'extend running',
    e1.ok,
    pA.state,
    pA.daysLeft,
    '| ended',
    e2.ok,
    pB.state,
    pB.daysLeft,
    '| paid ahead:',
    e3.error,
    '| email',
    gift.map((g: any) => g.subject),
    '| audit',
    audits.length
  );
  if (
    !e1.ok ||
    pA.daysLeft !== 15 ||
    !e2.ok ||
    pB.state !== 'TRIAL' ||
    pB.daysLeft !== 7 ||
    e3.ok ||
    gift.length !== 1 ||
    audits.length !== 2
  )
    fail('extend trial');

  // 3) Free time: Pro after an ended plan; Pro over paid Basic; Basic after paid Pro.
  await set(Bx, { ts: ago(40), te: ago(10) });
  const f1: any = await AP.giveFreeTime(actor, Bx, 'PRO', 30, why);
  const pB2 = await plan(Bx);
  const f2: any = await AP.giveFreeTime(actor, C, 'PRO', 10, why);
  const pC = await plan(C);
  const evC = (
    await sql`select kind, amount from subscription_events where salon_id = ${C} and actor_id = ${admin.id} order by created_at, kind desc`
  ).map((e: any) => `${e.kind}:${e.amount}`);
  await set(D, { ts: ago(40), te: ago(10), plan: 'PRO', cycle: 'MONTHLY', pu: ahead(10) });
  const f3: any = await AP.giveFreeTime(actor, D, 'BASIC', 30, why);
  const pD = await plan(D);
  console.log(
    'free pro',
    f1.ok,
    pB2.state,
    pB2.paidPlan,
    pB2.daysLeft,
    '| pro over basic',
    f2.ok,
    pC.paidPlan,
    pC.daysLeft,
    evC,
    '| basic after pro',
    f3.ok,
    pD.paidPlan,
    pD.nextPlan?.plan,
    days(pD.nextPlan?.from ?? null),
    pD.daysLeft
  );
  if (!f1.ok || pB2.state !== 'ACTIVE' || pB2.paidPlan !== 'PRO' || pB2.daysLeft !== 30)
    fail('free pro');
  if (
    !f2.ok ||
    pC.paidPlan !== 'PRO' ||
    pC.daysLeft !== 25 ||
    evC.join() !== 'UPGRADED:0,FREE_TIME:0'
  )
    fail('pro over basic');
  if (
    !f3.ok ||
    pD.paidPlan !== 'PRO' ||
    pD.nextPlan?.plan !== 'BASIC' ||
    days(pD.nextPlan!.from) !== 10 ||
    pD.daysLeft !== 40
  )
    fail('basic after pro');

  // 4) End a plan: with grace, then without; then nothing left to end.
  const x1: any = await AP.endPlanNow(actor, Bx, false, why);
  const s1 = await plan(Bx);
  const x2: any = await AP.endPlanNow(actor, Bx, true, why);
  const s2 = await plan(Bx);
  const x3: any = await AP.endPlanNow(actor, Bx, true, why);
  const x4: any = await AP.endPlanNow(actor, D, false, why);
  const sD = await plan(D);
  console.log(
    'end',
    x1.ok,
    s1.state,
    '→',
    x2.ok,
    s2.state,
    s2.access,
    '| again:',
    x3.error,
    '| D with waiting basic',
    x4.ok,
    sD.state,
    sD.nextPlan
  );
  if (
    !x1.ok ||
    s1.state !== 'GRACE' ||
    !x2.ok ||
    s2.state !== 'EXPIRED' ||
    x3.ok ||
    !x4.ok ||
    sD.state !== 'GRACE' ||
    sD.nextPlan
  )
    fail('end plan');

  // 5) Refunds: partial and whole; a held payment is refunded whole and closed.
  const pay = (
    s: string,
    o: any
  ) => sql`insert into subscription_payments (salon_id, plan, billing_cycle, amount, live, order_id, plan_version, status, receipt_no, payment_id, paid_at, failure_reason)
      values (${s}, ${o.plan ?? 'PRO'}, 'MONTHLY', ${o.amount ?? 200}, ${o.live ?? true}, ${o.order}, 1, ${o.status}, ${o.receipt ?? null}, ${o.pid}, now(), ${o.reason ?? null}) returning id`;
  const [paid] = await pay(A, {
    order: 'order_ADM1',
    status: 'PAID',
    receipt: 'SW-TEST-000001',
    pid: 'pay_ADM1',
  });
  const r1: any = await AP.recordRefund(actor, paid.id, 250, why);
  const r2: any = await AP.recordRefund(actor, paid.id, 100, why);
  const r3: any = await AP.recordRefund(actor, paid.id, 101, why);
  const r4: any = await AP.recordRefund(actor, paid.id, 100, why);
  const [after] =
    await sql`select status, refunded_amount from subscription_payments where id = ${paid.id}`;
  const [held] = await pay(A, {
    order: 'order_ADM2',
    status: 'NEEDS_REVIEW',
    pid: 'pay_ADM2',
    reason: 'Amount differs',
  });
  const r5: any = await AP.recordRefund(actor, held.id, 50, why);
  const r6: any = await AP.recordRefund(actor, held.id, 200, why);
  const [heldAfter] =
    await sql`select status, refunded_amount from subscription_payments where id = ${held.id}`;
  console.log(
    'refunds',
    r1.error,
    '|',
    r2.ok,
    '|',
    r3.error,
    '|',
    r4.ok,
    after,
    '| held:',
    r5.error,
    r6.ok,
    heldAfter
  );
  if (
    r1.ok ||
    !r2.ok ||
    r3.ok ||
    !r4.ok ||
    after.refunded_amount !== 200 ||
    after.status !== 'PAID' ||
    r5.ok ||
    !r6.ok ||
    heldAfter.status !== 'REFUNDED'
  )
    fail('refunds');

  // 6) A held payment applied by the super admin: plan given, receipt issued; overview lists it first.
  await set(F, { ts: ago(10), te: ahead(20) });
  const [h2] = await pay(F, {
    order: 'order_ADM3',
    status: 'NEEDS_REVIEW',
    pid: 'pay_ADM3',
    reason: 'Amount paid (150 INR) differs from the order.',
  });
  const ov1 = await AP.planOverview();
  const a1: any = await AP.approveHeldPayment(actor, h2.id, why);
  const a2: any = await AP.approveHeldPayment(actor, h2.id, why);
  const [h2After] =
    await sql`select status, receipt_no, period_start from subscription_payments where id = ${h2.id}`;
  const pF = await plan(F);
  const ov2 = await AP.planOverview();
  console.log(
    'approve',
    a1.ok,
    h2After.status,
    h2After.receipt_no,
    days(h2After.period_start),
    '| plan',
    pF.state,
    pF.paidPlan,
    '| again:',
    a2.error,
    '| review list',
    ov1.review.some((r: any) => r.id === h2.id),
    '→',
    ov2.review.some((r: any) => r.id === h2.id)
  );
  if (
    !a1.ok ||
    h2After.status !== 'PAID' ||
    !/^SW-\d{4}-\d{6}$/.test(h2After.receipt_no) ||
    days(h2After.period_start) !== 20 ||
    pF.paidPlan !== 'PRO' ||
    a2.ok ||
    !ov1.review.some((r: any) => r.id === h2.id) ||
    ov2.review.some((r: any) => r.id === h2.id)
  )
    fail('approve held');

  // 7) Overview adds up.
  const c = ov2.counts;
  const [{ live }] =
    await sql`select count(*)::int as live from salon_subscriptions ss join salons s on s.id = ss.salon_id where s.status = 'ACTIVE'`;
  console.log(
    'overview',
    c,
    'mrr',
    ov2.mrr,
    'conv',
    ov2.conversion,
    'money',
    ov2.money,
    '| attention',
    ov2.attention.length
  );
  if (c.trial + c.basic + c.pro + c.grace + c.expired !== live || ov2.money.refunded < 200)
    fail('overview');
});
