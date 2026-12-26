// Creates (or promotes) a Sanwaro super admin or executive and prints a one-time
// link to set their password.
//   npm run admin:create -- --phone 98765xxxxx --name "Your Name" --email you@example.com [--role EXECUTIVE] [--reset-2fa]
// --reset-2fa clears two-step sign-in (lost phone and recovery codes); it is set up again on next sign-in.
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import postgres from 'postgres';

const { values } = parseArgs({
  options: {
    phone: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', default: 'SUPER_ADMIN' },
    'reset-2fa': { type: 'boolean', default: false },
  },
});

const digits = (values.phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
if (!/^[6-9]\d{9}$/.test(digits) || !values.name || !values.email?.includes('@')) {
  console.error(
    'Usage: npm run admin:create -- --phone 98765xxxxx --name "Your Name" --email you@example.com [--role SUPER_ADMIN|EXECUTIVE]'
  );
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
  const [clash] =
    await sql`select phone from users where lower(email) = ${email} and phone <> ${phone}`;
  if (clash) throw new Error(`${email} is already used by another account`);

  const [user] = await sql`
    insert into users (phone, name, email, platform_role, phone_verified_at)
    values (${phone}, ${values.name}, ${email}, ${values.role}, now())
    on conflict (phone) do update set name = excluded.name, email = excluded.email,
      platform_role = excluded.platform_role, status = 'ACTIVE', updated_at = now()
    returning id, password_hash`;

  if (values['reset-2fa']) {
    await sql`update users set totp_secret = null, totp_pending_secret = null, totp_enabled_at = null,
                totp_last_step = null where id = ${user.id}`;
    await sql`delete from recovery_codes where user_id = ${user.id}`;
    await sql`delete from sessions where user_id = ${user.id}`;
    await sql`insert into audit_log (actor_id, action, target_type, target_id, meta)
              values (null, 'auth.2fa_reset', 'user', ${user.id}, ${sql.json({ via: 'cli' })})`;
    console.log('Two-step sign-in was reset. Set it up again on your next sign-in.');
  }

  await sql`insert into audit_log (actor_id, action, target_type, target_id, meta)
            values (null, 'admin.created', 'user', ${user.id}, ${sql.json({ role: values.role, via: 'cli' })})`;

  const token = randomBytes(32).toString('base64url');
  await sql`
    insert into auth_tokens (user_id, purpose, token_hash, expires_at)
    values (${user.id}, 'ACTIVATE', ${createHash('sha256').update(token).digest('hex')}, now() + interval '48 hours')`;

  const base = process.env.APP_URL ?? 'http://localhost:4028';
  console.log(
    `\n${values.role === 'SUPER_ADMIN' ? 'Super admin' : 'Executive'} ready: ${values.name} (${phone}, ${email})`
  );
  console.log(`You can sign in now with your mobile number + OTP.`);
  console.log(
    `To ${user.password_hash ? 'reset' : 'set'} a password, open this link within 48 hours:\n  ${base}/activate/${token}\n`
  );
} catch (e) {
  console.error('Failed:', e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
