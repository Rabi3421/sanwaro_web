/**
 * For tests that need several connections at once, so they can't run inside one rolled-back
 * transaction. They SAVE data, so they only run on the throwaway databases scripts/test.mjs makes.
 */
import postgres from 'postgres';

const url = new URL(process.env.DATABASE_URL!);
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  !url.pathname.startsWith('/sanwaro_test_')
)
  throw new Error('This test saves data. Run it with: npm test');

export const sql: any = postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max: Number(process.env.TEST_POOL) || 20,
  max_pipeline: 1, // like src/server/db.ts
  onnotice: () => {},
});
(globalThis as any).__sanwaroSql = sql;
console.info = () => {};

let failures = 0;
export function check(what: string, ok: unknown, got?: unknown) {
  if (ok) return console.log('ok  ', what);
  failures++;
  console.log('FAIL', what, got === undefined ? '' : JSON.stringify(got));
}
export async function done() {
  await sql.end();
  console.log(failures ? `${failures} CHECKS FAILED` : 'ALL CHECKS PASSED');
  process.exit(failures ? 1 : 0);
}

/** Salon 1 or 2 from the fixtures, with its people and services. */
export async function salon(n: 1 | 2) {
  const [s] = await sql`select id, owner_id as owner from salons where slug = ${`test-salon-${n}`}`;
  const team =
    await sql`select user_id as id, display_name as name from salon_members where salon_id = ${s.id} order by display_name`;
  const services = await sql`select id, name, category_id from services where salon_id = ${s.id}`;
  const who = (name: string) => team.find((t: any) => t.name.startsWith(name)).id as string;
  return {
    id: s.id as string,
    owner: s.owner as string,
    ravi: who('Ravi'),
    sonu: who('Sonu'),
    desk: who('Priya'),
    haircut: services.find((x: any) => x.name === 'Haircut').id as string,
    shave: services.find((x: any) => x.name === 'Shave').id as string,
    category: services[0].category_id as string,
  };
}
export async function customer(i: number) {
  const phone = `+9170000${String(i).padStart(5, '0')}`;
  const [u] =
    await sql`insert into users (phone, name) values (${phone}, ${`Customer ${i}`}) returning id, name, phone`;
  return u;
}
export async function endPlan(salonId: string) {
  await sql`update salon_subscriptions set trial_started_at = now() - interval '60 days',
              trial_ends_at = now() - interval '30 days' where salon_id = ${salonId}`;
}
