// Test fixture: an approved salon with an owner who has a password.
// Owner: owner@sanwaro.test / Salon2026ok (+91 90000 00002). Remove with: npm run test:cleanup
// --with-team also adds services, stylists Ravi (+91 90000 00004) and Sonu (…05), and reception (…06).
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });
const salt = randomBytes(16);
const hash = await promisify(scrypt)('Salon2026ok', salt, 64);
const passwordHash = `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;

try {
  const [u] = await sql`
    insert into users (phone, name, email, password_hash, phone_verified_at, email_verified_at)
    values ('+919000000002', 'Test Owner', 'owner@sanwaro.test', ${passwordHash}, now(), now())
    returning id`;
  const [s] = await sql`
    insert into salons (slug, name, phone, owner_id, status, address, city, pincode, upi_id, location)
    values ('test-hair-studio-bhubaneswar', 'Test Hair Studio', '+919000000002', ${u.id}, 'ACTIVE',
      'Plot 12, Saheed Nagar', 'Bhubaneswar', '751007', '9000000002@ybl',
      ST_SetSRID(ST_MakePoint(85.8245, 20.2961), 4326)::geography)
    returning id`;
  await sql`
    insert into salon_members (salon_id, user_id, role, display_name)
    values (${s.id}, ${u.id}, 'OWNER', 'Test Owner')`;
  if (process.argv.includes('--with-team')) {
    for (const [name, category, price, mins] of [
      ['Haircut', 'haircuts', 100, 30],
      ['Shave', 'beard-grooming', 50, 15],
      ['Beard trim', 'beard-grooming', 60, 15],
    ]) {
      await sql`insert into services (salon_id, name, category, price, duration_min)
                values (${s.id}, ${name}, ${category}, ${price}, ${mins})`;
    }
    // One salon category per type, like migration 0018 does for older salons.
    await sql`
      insert into service_categories (salon_id, name, type)
      select distinct ${s.id}::uuid, initcap(replace(category, '-', ' ')), category
      from services where salon_id = ${s.id}`;
    await sql`
      update services x set category_id = c.id from service_categories c
      where x.salon_id = ${s.id} and c.salon_id = x.salon_id and c.type = x.category`;
    for (const [phone, name, role] of [
      ['+919000000004', 'Ravi Kumar', 'STAFF'],
      ['+919000000005', 'Sonu Das', 'STAFF'],
      ['+919000000006', 'Priya Reception', 'RECEPTION'],
    ]) {
      const [m] =
        await sql`insert into users (phone, name) values (${phone}, ${name}) returning id`;
      const salary = role === 'STAFF' ? 0 : 12000;
      await sql`insert into salon_members (salon_id, user_id, role, display_name, commission_pct, serves_customers,
                                           pay_type, monthly_salary)
                values (${s.id}, ${m.id}, ${role}, ${name}, ${role === 'STAFF' ? 40 : 0}, ${role === 'STAFF'},
                        ${role === 'STAFF' ? 'COMMISSION' : 'SALARY'}, ${salary})`;
      await sql`insert into staff_salary_history (salon_id, staff_id, effective_month, monthly_salary)
                values (${s.id}, ${m.id}, date_trunc('month', now() at time zone 'Asia/Kolkata')::date, ${salary})`;
    }
  }
  console.log('seeded Test Hair Studio');
} finally {
  await sql.end();
}
