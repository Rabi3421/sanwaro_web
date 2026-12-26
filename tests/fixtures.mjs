// Made-up salons for the test database: eight active, on their trial. Salons 1 and 2 have a team
// and sort last by id, because the subscription tests take the first few salons and expect none.
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });
const person = async (phone, name) =>
  (
    await sql`insert into users (phone, name, phone_verified_at) values (${phone}, ${name}, now()) returning id`
  )[0].id;

for (let n = 1; n <= 8; n++) {
  const owner = await person(`+9180000${n}0000`, `Owner ${n}`);
  const [s] = await sql`
    insert into salons (id, slug, name, phone, owner_id, status, address, city, pincode, opens_at, closes_at, location)
    values (${`${n > 2 ? '1' : 'f'}000000${n}-0000-4000-8000-000000000000`}, ${`test-salon-${n}`}, ${`Test Salon ${n}`}, ${`+9180000${n}0000`}, ${owner}, 'ACTIVE', 'Plot 1',
            'Bhubaneswar', '751007', '09:00', '21:00', ST_SetSRID(ST_MakePoint(85.82, ${20.29 + n / 100}), 4326)::geography)
    returning id`;
  await sql`insert into salon_members (salon_id, user_id, role, display_name) values (${s.id}, ${owner}, 'OWNER', ${`Owner ${n}`})`;
  await sql`insert into salon_subscriptions (salon_id, trial_started_at, trial_ends_at)
            values (${s.id}, now(), now() + interval '30 days')`;
  await sql`insert into subscription_events (salon_id, kind, plan) values (${s.id}, 'TRIAL_STARTED', 'PRO')`;
  if (n > 2) continue;
  const [cat] =
    await sql`insert into service_categories (salon_id, name, type) values (${s.id}, 'Haircuts', 'haircuts') returning id`;
  for (const [name, price, mins] of [
    ['Haircut', 200, 30],
    ['Shave', 100, 15],
  ])
    await sql`insert into services (salon_id, name, category, category_id, price, duration_min)
              values (${s.id}, ${name}, 'haircuts', ${cat.id}, ${price}, ${mins})`;
  for (const [i, name, role] of [
    [1, 'Ravi Kumar', 'STAFF'],
    [2, 'Sonu Das', 'STAFF'],
    [3, 'Priya Desk', 'RECEPTION'],
  ]) {
    const id = await person(`+9180000${n}000${i}`, name);
    await sql`insert into salon_members (salon_id, user_id, role, display_name, serves_customers, commission_pct)
              values (${s.id}, ${id}, ${role}, ${name}, ${role === 'STAFF'}, ${role === 'STAFF' ? 40 : 0})`;
  }
}
await sql.end();
