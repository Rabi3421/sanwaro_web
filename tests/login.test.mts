// Login codes and shared limits when many requests arrive at the same moment.
import { check, done, sql } from './live.mts';

const { requestOtp, verifyOtp } = await import('../src/server/auth/otp.ts');
const { hit, clearHits, ipBucket } = await import('../src/server/rate-limit.ts');
const all = <T,>(n: number, f: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: n }, (_, i) => f(i)));

// 20 wrong guesses at once count as 20 tries, and only 5 are looked at.
const p1 = '+917100000001';
const sent: any = await requestOtp(p1, 'LOGIN', '10.0.0.1');
const wrong = String((Number(sent.devCode) + 1) % 1_000_000).padStart(6, '0');
const tries: any[] = await all(20, () => verifyOtp(p1, 'LOGIN', wrong));
const [{ attempts }] = await sql`select attempts from otp_codes where phone = ${p1}`;
check('20 simultaneous wrong codes count as 20 tries', attempts === 20, attempts);
check(
  'only 4 of them still had a try left',
  tries.filter((t) => /left/.test(t.error)).length === 4
);
check('then even the right code is refused', !(await verifyOtp(p1, 'LOGIN', sent.devCode)).ok);

// The right code works once, even when sent 5 times together.
const p2 = '+917100000002';
const good: any = await requestOtp(p2, 'LOGIN', '10.0.0.1');
const uses = await all(5, () => verifyOtp(p2, 'LOGIN', good.devCode));
check('a right code signs in exactly once', uses.filter((u) => u.ok).length === 1, uses);

// Ten taps on "send code" send one SMS.
const p3 = '+917100000003';
const sends = await all(10, () => requestOtp(p3, 'LOGIN', '10.0.0.2'));
const [{ n }] = await sql`select count(*)::int as n from otp_codes where phone = ${p3}`;
check(
  '10 simultaneous requests send one code',
  n === 1 && sends.filter((s) => s.ok).length === 1,
  n
);

// One internet address asking for codes for many numbers is stopped.
const many = await all(40, (i) => requestOtp(`+9172000000${10 + i}`, 'LOGIN', '10.0.0.3'));
check('one address gets 30 codes an hour', many.filter((m) => m.ok).length === 30);
check('another address still works', (await requestOtp('+917300000001', 'LOGIN', '10.0.0.4')).ok);

const hits = await all(50, () => hit('x', 10, 60));
check('50 simultaneous hits: 10 allowed', hits.filter((h) => h.ok).length === 10);
await clearHits('x');
check('cleared', (await hit('x', 10, 60)).ok);
await hit('y', 1, 60);
await sql`update rate_limits set resets_at = now() - interval '1 second'`;
check('a finished window starts again', (await hit('y', 1, 60)).ok);
const [{ raw }] = await sql`select count(*)::int as raw from rate_limits where key like '%10.0%'`;
check('no internet address is stored in the limits', raw === 0);

check('IPv4', ipBucket('1.2.3.4') === '1.2.3.4');
check('IPv4 inside IPv6', ipBucket('::ffff:1.2.3.4') === '1.2.3.4');
check(
  'IPv6: same /64 is one address',
  ipBucket('2405:201:a00:1::5') === ipBucket('2405:0201:0a00:0001:ffff:1:2:3') &&
    ipBucket('2405:201:a00:1::5') !== ipBucket('2405:201:a00:2::5'),
  ipBucket('2405:201:a00:1::5')
);
await done();
