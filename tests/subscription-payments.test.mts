// Subscriptions phase 3: paying for a plan with Razorpay. Razorpay's API is faked; signatures are real.
import { createHmac } from 'node:crypto';
import { fail, rolledBack } from './harness.mts';

process.env.RAZORPAY_KEY_ID = 'rzp_test_FAKEKEY';
process.env.RAZORPAY_KEY_SECRET = 'test_secret_abc';
process.env.RAZORPAY_WEBHOOK_SECRET = 'hook_secret_xyz';
const sign = (s: string, k: string) => createHmac('sha256', k).update(s).digest('hex');
const DAY = 864e5;

// Fake Razorpay: orders are remembered; payments are whatever the test puts in `payments`.
const orders: any[] = [];
const payments: Record<string, any> = {};
const calls: string[] = [];
globalThis.fetch = (async (url: string, init: any) => {
  const path = String(url).replace('https://api.razorpay.com/v1', '');
  calls.push(`${init?.method ?? 'GET'} ${path}`);
  const auth = init?.headers?.Authorization;
  if (auth !== 'Basic ' + Buffer.from('rzp_test_FAKEKEY:test_secret_abc').toString('base64'))
    return new Response('{"error":{"description":"bad auth"}}', { status: 401 });
  const json = (b: any) => new Response(JSON.stringify(b), { status: 200 });
  if (path === '/orders') {
    const body = JSON.parse(init.body);
    const o = {
      id: `order_T${orders.length + 1}`,
      amount: body.amount,
      currency: body.currency,
      status: 'created',
      receipt: body.receipt,
    };
    orders.push(o);
    return json(o);
  }
  let m = path.match(/^\/payments\/(\w+)\/capture$/);
  if (m && payments[m[1]]?.raceCaptured) {
    // Razorpay captured it first: our capture call fails, the payment is captured anyway.
    payments[m[1]] = { ...payments[m[1]], status: 'captured' };
    return new Response('{"error":{"description":"already captured"}}', { status: 400 });
  }
  if (m) return json((payments[m[1]] = { ...payments[m[1]], status: 'captured' }));
  m = path.match(/^\/payments\/(\w+)$/);
  if (m && payments[m[1]]) return json(payments[m[1]]);
  return new Response('{"error":{"description":"not found"}}', { status: 404 });
}) as any;

await rolledBack(async (sql) => {
  const W = '../src/';
  const P = await import(W + 'lib/plans.ts');
  const PAY = await import(W + 'server/plan-payments.ts');
  const RZ = await import(W + 'server/razorpay.ts');
  const SUB = await import(W + 'server/subscription.ts');

  // 1) What a payment buys (pure rules).
  const now = Date.parse('2027-01-10T06:00:00Z');
  const row = (o: any) => ({
    trialStartedAt: new Date(now - 10 * DAY),
    trialEndsAt: new Date(now + 20 * DAY),
    plan: null,
    billingCycle: null,
    paidUntil: null,
    pendingPlan: null,
    ...o,
  });
  const inTrial = P.nextTerm(row({}), 'PRO', 'MONTHLY', now);
  const active = row({
    trialStartedAt: new Date(now - 60 * DAY),
    trialEndsAt: new Date(now - 30 * DAY),
    plan: 'BASIC',
    billingCycle: 'MONTHLY',
    paidUntil: new Date(now + 5 * DAY),
  });
  const renew = P.nextTerm(active, 'BASIC', 'YEARLY', now);
  const sw = P.nextTerm(active, 'PRO', 'MONTHLY', now);
  const grace = P.nextTerm(
    { ...active, paidUntil: new Date(now - 1 * DAY) },
    'PRO',
    'MONTHLY',
    now
  );
  const expired = P.nextTerm(
    { ...active, paidUntil: new Date(now - 10 * DAY) },
    'BASIC',
    'MONTHLY',
    now
  );
  const ahead = P.nextTerm(
    { ...active, paidUntil: new Date(now + 401 * DAY), billingCycle: 'YEARLY' },
    'BASIC',
    'YEARLY',
    now
  );
  const at = (q: any) =>
    q.ok
      ? Math.round((Date.parse(q.start) - now) / DAY) +
        '→' +
        Math.round((Date.parse(q.end) - now) / DAY) +
        ' ' +
        q.kind +
        ' ₹' +
        q.amount
      : 'no: ' + q.reason;
  console.log(
    'trial',
    at(inTrial),
    '| renew',
    at(renew),
    '| switch',
    at(sw),
    '| grace',
    at(grace),
    '| expired',
    at(expired),
    '| ahead',
    at(ahead)
  );
  if (
    at(inTrial) !== '20→50 PLAN_STARTED ₹200' ||
    at(renew) !== '5→370 RENEWED ₹1000' ||
    sw.ok ||
    at(grace) !== '-1→29 PLAN_STARTED ₹200' ||
    at(expired) !== '0→30 PLAN_STARTED ₹100' ||
    ahead.ok
  )
    fail('nextTerm');

  // A salon on its trial, with an owner; another salon to try to cross over.
  const [s1, s2] = await sql`select id from salons where status = 'ACTIVE' order by id limit 2`;
  const S = s1.id;
  await sql`update salon_subscriptions set trial_started_at = now() - interval '10 days', trial_ends_at = now() + interval '20 days',
              plan = null, billing_cycle = null, paid_until = null where salon_id = ${S}`;
  const [u] =
    await sql`insert into users (id, phone, name, email) values (gen_random_uuid(), '+919990000501', 'Pay Owner', 'payowner@example.test') returning id`;
  await sql`insert into salon_members (salon_id, user_id, role) values (${S}, ${u.id}, 'OWNER')`;
  const trialEnd = (
    await sql`select trial_ends_at from salon_subscriptions where salon_id = ${S}`
  )[0].trial_ends_at.getTime();

  // 2) Start: price from the server, order made, row CREATED.
  const bad: any = await PAY.startCheckout(S, u.id, 'GOLD', 'MONTHLY');
  const c1: any = await PAY.startCheckout(S, u.id, 'PRO', 'MONTHLY');
  const [r1] =
    await sql`select status, amount, live, plan, billing_cycle from subscription_payments where order_id = ${c1.orderId}`;
  console.log(
    'bad plan:',
    bad.error,
    '| start',
    c1.ok,
    c1.orderId,
    c1.amount,
    c1.keyId,
    c1.prefill,
    '| row',
    r1
  );
  if (
    bad.ok ||
    !c1.ok ||
    c1.amount !== 20000 ||
    r1.status !== 'CREATED' ||
    r1.live ||
    orders[0].amount !== 20000
  )
    fail('start');

  // 3) Confirm: bad signature refused; other salon can't see it; good one applies.
  payments.pay_A = {
    id: 'pay_A',
    order_id: c1.orderId,
    amount: 20000,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
  };
  const forged: any = await PAY.confirmCheckout(S, {
    orderId: c1.orderId,
    paymentId: 'pay_A',
    signature: sign('x', 'nope'),
  });
  const cross: any = await PAY.confirmCheckout(s2.id, {
    orderId: c1.orderId,
    paymentId: 'pay_A',
    signature: sign(`${c1.orderId}|pay_A`, 'test_secret_abc'),
  });
  const ok1: any = await PAY.confirmCheckout(S, {
    orderId: c1.orderId,
    paymentId: 'pay_A',
    signature: sign(`${c1.orderId}|pay_A`, 'test_secret_abc'),
  });
  const plan1 = await SUB.getSalonPlan(S);
  const [p1] =
    await sql`select status, receipt_no, method, period_start, period_end from subscription_payments where order_id = ${c1.orderId}`;
  console.log(
    'forged:',
    forged.error,
    '| cross:',
    cross.error,
    '| ok',
    ok1,
    '| plan',
    plan1.state,
    plan1.access,
    plan1.paidPlan,
    '| row',
    p1.status,
    p1.receipt_no,
    p1.method
  );
  if (
    forged.ok ||
    cross.ok ||
    !ok1.ok ||
    ok1.status !== 'PAID' ||
    plan1.state !== 'TRIAL' ||
    plan1.access !== 'PRO' ||
    plan1.paidPlan !== 'PRO'
  )
    fail('confirm');
  if (
    Math.abs(p1.period_start.getTime() - trialEnd) > 1000 ||
    Math.abs(p1.period_end.getTime() - trialEnd - 30 * DAY) > 1000 ||
    !/^SW-\d{4}-\d{6}$/.test(p1.receipt_no)
  )
    fail('trial days kept');

  // 4) The webhook for the same payment, and a double click, change nothing.
  const h1 = await PAY.handleRazorpayEvent({
    event: 'payment.captured',
    payload: { payment: { entity: payments.pay_A } },
  });
  const again: any = await PAY.confirmCheckout(S, {
    orderId: c1.orderId,
    paymentId: 'pay_A',
    signature: sign(`${c1.orderId}|pay_A`, 'test_secret_abc'),
  });
  const evs =
    await sql`select kind, amount from subscription_events where salon_id = ${S} and kind in ('PLAN_STARTED','RENEWED')`;
  const until1 = (
    await sql`select paid_until from salon_subscriptions where salon_id = ${S}`
  )[0].paid_until.getTime();
  console.log('webhook replay', h1, '| again already', again.already, '| events', evs);
  if (
    h1 !== 'already' ||
    !again.already ||
    evs.length !== 1 ||
    evs[0].amount !== 200 ||
    until1 !== p1.period_end.getTime()
  )
    fail('idempotent');

  // 4b) Out of order: "authorized" arriving after the payment was applied changes nothing.
  const late = await PAY.handleRazorpayEvent({
    event: 'payment.authorized',
    payload: { payment: { entity: { ...payments.pay_A, status: 'authorized' } } },
  });
  console.log('late authorized:', late);
  if (late !== 'already') fail('late authorized');

  // 5) Choosing Basic while Pro is paid ahead: since phase 4 that buys Basic from the end of Pro.
  const sw2 = P.nextTerm((await SUB.getSalonPlan(S)).row, 'BASIC', 'MONTHLY');
  console.log(
    'basic after pro:',
    sw2.ok && sw2.kind,
    sw2.ok && sw2.start === p1.period_end.toISOString()
  );
  if (!sw2.ok || sw2.kind !== 'DOWNGRADE_SCHEDULED' || sw2.start !== p1.period_end.toISOString())
    fail('move down quote');

  // 6) Renew Pro yearly: first try fails, the retry is "authorized" and gets captured.
  const c2: any = await PAY.startCheckout(S, u.id, 'PRO', 'YEARLY');
  const hf = await PAY.handleRazorpayEvent({
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          id: 'pay_F',
          order_id: c2.orderId,
          amount: 200000,
          currency: 'INR',
          status: 'failed',
          error_description: 'Card declined',
        },
      },
    },
  });
  const [f2] =
    await sql`select status, failure_reason from subscription_payments where order_id = ${c2.orderId}`;
  payments.pay_B = {
    id: 'pay_B',
    order_id: c2.orderId,
    amount: 200000,
    currency: 'INR',
    status: 'authorized',
    method: 'card',
    raceCaptured: true,
  };
  const ok2: any = await PAY.confirmCheckout(S, {
    orderId: c2.orderId,
    paymentId: 'pay_B',
    signature: sign(`${c2.orderId}|pay_B`, 'test_secret_abc'),
  });
  const until2 = (
    await sql`select paid_until from salon_subscriptions where salon_id = ${S}`
  )[0].paid_until.getTime();
  const [k2] =
    await sql`select kind, amount from subscription_events where salon_id = ${S} order by created_at desc, kind desc limit 1`;
  console.log(
    'failed first',
    hf,
    f2,
    '| retry',
    ok2.status,
    calls.includes('POST /payments/pay_B/capture'),
    '| +days',
    Math.round((until2 - until1) / DAY),
    k2
  );
  if (
    hf !== 'failed' ||
    f2.status !== 'FAILED' ||
    !ok2.ok ||
    ok2.status !== 'PAID' ||
    !calls.includes('POST /payments/pay_B/capture') ||
    Math.round((until2 - until1) / DAY) !== 365
  )
    fail('renew after failure');

  // 7) Webhook with the wrong amount: money noted for review, plan untouched, admins told.
  await sql`update salon_subscriptions set paid_until = now() + interval '40 days', trial_ends_at = now() - interval '1 day', trial_started_at = now() - interval '31 days' where salon_id = ${S}`;
  const c3: any = await PAY.startCheckout(S, u.id, 'PRO', 'MONTHLY');
  const before = (
    await sql`select paid_until from salon_subscriptions where salon_id = ${S}`
  )[0].paid_until.getTime();
  const h3 = await PAY.handleRazorpayEvent({
    event: 'order.paid',
    payload: {
      payment: {
        entity: {
          id: 'pay_C',
          order_id: c3.orderId,
          amount: 100,
          currency: 'INR',
          status: 'captured',
          method: 'upi',
        },
      },
    },
  });
  const [r3] =
    await sql`select status, receipt_no, failure_reason from subscription_payments where order_id = ${c3.orderId}`;
  const after = (
    await sql`select paid_until from salon_subscriptions where salon_id = ${S}`
  )[0].paid_until.getTime();
  const alerts =
    await sql`select count(*)::int as n from email_log where kind = 'PAYMENT_REVIEW' and created_at > now() - interval '1 minute'`;
  console.log(
    'wrong amount',
    h3,
    r3,
    '| plan unchanged',
    before === after,
    '| alerts',
    alerts[0].n
  );
  if (r3.status !== 'NEEDS_REVIEW' || r3.receipt_no || before !== after) fail('amount check');
  const unknown = await PAY.handleRazorpayEvent({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_Z',
          order_id: 'order_NOTOURS',
          amount: 1,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  });
  if (unknown !== 'not ours') fail('unknown order');

  // 8) Lists and receipts stay inside the salon.
  const list = await PAY.planPayments(S);
  const rec = await PAY.planReceipt(S, list.find((x: any) => x.status === 'PAID').id);
  const other = await PAY.planReceipt(s2.id, rec!.id);
  console.log(
    'payments',
    list.map((x: any) => `${x.status}:${x.amount}`),
    '| receipt',
    rec?.receiptNo,
    rec?.salonName,
    '| other salon',
    other
  );
  if (list.length !== 3 || !rec || other) fail('lists');

  // 9) Webhook signature, and no keys = no payments.
  const body = JSON.stringify({ event: 'payment.captured' });
  const sigOk = RZ.webhookSignatureOk(body, sign(body, 'hook_secret_xyz'));
  const sigBad = RZ.webhookSignatureOk(body, sign(body + ' ', 'hook_secret_xyz'));
  const sigNone = RZ.webhookSignatureOk(body, null);
  delete process.env.RAZORPAY_KEY_ID;
  const off: any = await PAY.startCheckout(S, u.id, 'PRO', 'MONTHLY');
  console.log('webhook sig', sigOk, sigBad, sigNone, '| no keys:', off.error);
  if (!sigOk || sigBad || sigNone || off.ok) fail('signatures / switched off');
});
