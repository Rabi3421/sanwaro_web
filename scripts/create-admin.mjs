// Creates (or promotes) a Sanwaro super admin or executive and prints a one-time
// link to set their password.
//   npm run admin:create -- --phone 98765xxxxx --name "Your Name" --email you@example.com [--role EXECUTIVE]
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import postgres from 'postgres';

const { values } = parseArgs({
  options: {
    phone: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', default: 'SUPER_ADMIN' },
  },
});

const digits = (values.phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
if (!/^[6-9]\d{9}$/.test(digits) || !values.name || !values.email?.includes('@')) {
  console.error('Usage: npm run admin:create -- --phone 98765xxxxx --name "Your Name" --email you@example.com [--role SUPER_ADMIN|EXECUTIVE]');
  process.exit(1);
}
if (!['SUPER_ADMIN', 'EXECUTIVE'].includes(values.role)) {
  console.error('--role must be SUPER_ADMIN or EXECUTIVE');
  process.exit(1);
}

const phone = `+91${digits}`;
const email = values.email.trim().toLowerCase();
const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });

try {
  const [clash] = await sql`select phone from users where lower(email) = ${email} and phone <> ${phone}`;
  if (clash) throw new Error(`${email} is already used by another account`);

  const [user] = await sql`
    insert into users (phone, name, email, platform_role, phone_verified_at)
    values (${phone}, ${values.name}, ${email}, ${values.role}, now())
    on conflict (phone) do update set name = excluded.name, email = excluded.email,
      platform_role = excluded.platform_role, status = 'ACTIVE', updated_at = now()
    returning id, password_hash`;

  await sql`insert into audit_log (actor_id, action, target_type, target_id, meta)
            values (null, 'admin.created', 'user', ${user.id}, ${sql.json({ role: values.role, via: 'cli' })})`;

  const token = randomBytes(32).toString('base64url');
  await sql`
    insert into auth_tokens (user_id, purpose, token_hash, expires_at)
    values (${user.id}, 'ACTIVATE', ${createHash('sha256').update(token).digest('hex')}, now() + interval '48 hours')`;

  const base = process.env.APP_URL ?? 'http://localhost:4028';
  console.log(`\n${values.role === 'SUPER_ADMIN' ? 'Super admin' : 'Executive'} ready: ${values.name} (${phone}, ${email})`);
  console.log(`You can sign in now with your mobile number + OTP.`);
  console.log(`To ${user.password_hash ? 'reset' : 'set'} a password, open this link within 48 hours:\n  ${base}/activate/${token}\n`);
} catch (e) {
  console.error('Failed:', e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
