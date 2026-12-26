// Billing: totals are the server's, a visit is paid once, and bill numbers never repeat.
import { check, done, endPlan, salon, sql } from './live.mts';

const POS = await import('../src/server/pos.ts');
const BILL = await import('../src/server/billing.ts');
const Q = await import('../src/server/queue.ts');
const PR = await import('../src/server/products.ts');
const s = await salon(1);
const cut = (over: object = {}) => ({
  kind: 'SERVICE',
  serviceId: s.haircut,
  qty: 1,
  unitPrice: 200,
  staffId: s.ravi,
  ...over,
});
const sale = (over: object = {}) => ({
  mode: 'WALK_IN',
  customer: { type: 'GUEST' },
  lines: [cut()],
  ...over,
});
const sell = (actor: string, over: object = {}) =>
  POS.createSale(s.id, actor, sale(over)) as Promise<any>;

const walk: any = await Q.addWalkIn(s.id, s.desk, {
  name: 'Asha',
  phone: '',
  serviceIds: [s.haircut],
  staffId: s.ravi,
});
await Q.startService(s.id, s.desk, walk.id, s.ravi);
await Q.finishService(s.id, s.desk, walk.id);
const settle = {
  mode: 'SETTLE',
  appointmentId: walk.id,
  payments: [{ mode: 'CASH', amount: 200 }],
};
const twice = await Promise.all(Array.from({ length: 8 }, () => sell(s.desk, settle)));
check('8 simultaneous taps on Pay make one bill', twice.filter((r) => r.ok).length === 1, twice);

const ten = await Promise.all(Array.from({ length: 10 }, () => sell(s.owner)));
const nos = (await sql`select bill_no from bills where salon_id = ${s.id}`).map(
  (b: any) => b.bill_no
);
check(
  '10 sales at once all succeed',
  ten.every((r) => r.ok),
  ten.filter((r) => !r.ok)
);
check('with different bill numbers', new Set(nos).size === nos.length && nos.length === 11, nos);

check(
  'paying more than the bill is refused',
  !(await sell(s.owner, { payments: [{ mode: 'UPI', amount: 201 }] })).ok
);
check(
  'front desk can’t change a price',
  !(await sell(s.desk, { lines: [cut({ unitPrice: 150 })] })).ok
);
check(
  'front desk can’t type a discount',
  !(await sell(s.desk, { lines: [cut({ discount: 20 })] })).ok
);
const off = await sell(s.owner, {
  lines: [cut({ discount: 20 })],
  payments: [{ mode: 'CASH', amount: 100 }],
});
check(
  'the owner can: ₹200 less ₹20, ₹100 paid, ₹80 due',
  off.ok && off.total === 180 && off.balance === 80,
  off
);
const [e] = await sql`select amount from staff_earnings where bill_id = ${off.billId}`;
check('40% commission on ₹180 is ₹72', e.amount === 72, e);

const pays: any[] = await Promise.all(
  Array.from({ length: 5 }, () =>
    POS.addPayment(s.id, s.desk, { billId: off.billId, mode: 'UPI', amount: 80 })
  )
);
const [b] = await sql`select paid, status from bills where id = ${off.billId}`;
check(
  'the balance is collected once',
  pays.filter((p) => p.ok).length === 1 && b.paid === 180 && b.status === 'PAID',
  b
);

const p: any = await PR.addProduct(s.id, s.owner, {
  name: 'Hair wax',
  brand: '',
  category: '',
  use: 'RETAIL',
  unit: 'pcs',
  price: 118,
  mrp: null,
  cost: null,
  reorderLevel: 0,
  openingStock: 3,
  sku: '',
  barcode: '',
});
const [prod] = await sql`select id from products where salon_id = ${s.id}`;
check('product added', p.ok && prod, p);
if (prod) {
  const line = { kind: 'ITEM', productId: prod.id, qty: 2, unitPrice: 118, staffId: null };
  const two = await Promise.all([1, 2].map(() => sell(s.owner, { mode: 'SELL', lines: [line] })));
  const stock = async () => (await sql`select stock from products where id = ${prod.id}`)[0].stock;
  check(
    '3 in stock: two sales of 2 at once, one goes through',
    two.filter((r) => r.ok).length === 1 && (await stock()) === 1,
    two
  );
  const sold = two.find((r) => r.ok);
  check('voiding needs a reason', !(await BILL.voidBill(s.id, s.owner, sold.billId, '')).ok);
  const voids: any[] = await Promise.all(
    [1, 2, 3].map(() => BILL.voidBill(s.id, s.owner, sold.billId, 'Test mistake'))
  );
  check(
    'voided once; stock goes back once',
    voids.filter((v) => v.ok).length === 1 && (await stock()) === 3,
    await stock()
  );
}

await sql`update salons set gst_enabled = true, gst_rate = 18, gstin = '21ABCDE1234F1Z5' where id = ${s.id}`;
const gst = await sell(s.owner, { lines: [cut({ unitPrice: 118 })] });
const [t] = await sql`select total, tax from bills where id = ${gst.billId}`;
check('18% GST inside ₹118 is ₹18', t.total === 118 && t.tax === 18, t);

const walks: any[] = await Promise.all(
  Array.from({ length: 12 }, () =>
    Q.addWalkIn(s.id, s.desk, { name: '', phone: '', serviceIds: [s.haircut], staffId: null })
  )
);
check(
  '12 walk-ins at once get 12 different tokens',
  new Set(walks.map((w) => w.token)).size === 12,
  walks
);

await endPlan(s.id);
check('no new sales after the plan ends', !(await sell(s.owner)).ok);
await done();
