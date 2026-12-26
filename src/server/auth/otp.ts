import 'server-only';
import { sql, takeTurns } from '../db';
import { hashOtp, randomDigits, safeEqualHex } from '../crypto';
import { sendSms } from '../notify';
import { hit, ipBucket } from '../rate-limit';

type Purpose = 'LOGIN' | 'CHANGE_PHONE';

const CODE_TTL_MIN = 10;
const RESEND_AFTER_SEC = 30;
const MAX_PER_HOUR = 5;
/** Per internet address. Generous, because a whole mobile network can share one address. */
const MAX_PER_IP_HOUR = 30;
const MAX_ATTEMPTS = 5;

export type RequestOtpResult =
  { ok: true; devCode?: string } | { ok: false; error: string; retryAfterSec?: number };

export async function requestOtp(
  phone: string,
  purpose: Purpose,
  ip: string | null
): Promise<RequestOtpResult> {
  const bucket = ipBucket(ip);
  if (bucket && !(await hit(`otp-ip:${bucket}`, MAX_PER_IP_HOUR, 3600)).ok)
    return { ok: false, error: 'Too many codes requested. Try again in an hour.' };

  const code = randomDigits(6);
  // One request at a time per number, so two taps can't both pass the checks and send twice.
  const problem = await sql.begin(async (tx): Promise<RequestOtpResult | null> => {
    await takeTurns(tx, `otp:${phone}`);
    // clock_timestamp(), not now(): now() is when this transaction began, before the lock.
    const [recent] = await tx<{ last_sec: number | null; hour_count: number }[]>`
      select extract(epoch from clock_timestamp() - max(created_at))::int as last_sec,
             count(*) filter (where created_at > now() - interval '1 hour')::int as hour_count
      from otp_codes where phone = ${phone}`;
    if (recent.last_sec !== null && recent.last_sec < RESEND_AFTER_SEC) {
      const wait = RESEND_AFTER_SEC - Math.max(0, recent.last_sec);
      return {
        ok: false,
        error: `Please wait ${wait}s before asking for a new code.`,
        retryAfterSec: wait,
      };
    }
    if (recent.hour_count >= MAX_PER_HOUR)
      return { ok: false, error: 'Too many codes requested. Try again in an hour.' };
    await tx`
      insert into otp_codes (phone, purpose, code_hash, expires_at, ip)
      values (${phone}, ${purpose}, ${hashOtp(phone, code)},
              now() + make_interval(mins => ${CODE_TTL_MIN}::int), ${ip})`;
    return null;
  });
  if (problem) return problem;

  await sendSms(
    phone,
    `${code} is your Sanwaro code. It expires in ${CODE_TTL_MIN} minutes. Do not share it.`
  );

  // Developer convenience only: shows the code on screen when no SMS is sent.
  return process.env.NODE_ENV === 'production' ? { ok: true } : { ok: true, devCode: code };
}

export async function verifyOtp(
  phone: string,
  purpose: Purpose,
  code: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  // The try is counted before the code is checked, in one statement, so guesses sent at the
  // same moment each use up a try.
  const [row] = await sql<{ id: string; code_hash: string; attempts: number }[]>`
    update otp_codes set attempts = attempts + 1
    where consumed_at is null and id = (
      select id from otp_codes
      where phone = ${phone} and purpose = ${purpose}
        and consumed_at is null and expires_at > now()
      order by created_at desc limit 1)
    returning id, code_hash, attempts`;

  if (!row) return { ok: false, error: 'This code has expired. Ask for a new one.' };
  if (row.attempts > MAX_ATTEMPTS)
    return { ok: false, error: 'Too many wrong tries. Ask for a new code.' };

  if (!/^\d{6}$/.test(code) || !safeEqualHex(row.code_hash, hashOtp(phone, code))) {
    const left = MAX_ATTEMPTS - row.attempts;
    return {
      ok: false,
      error:
        left > 0
          ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`
          : 'Too many wrong tries. Ask for a new code.',
    };
  }

  // Single use: only one concurrent request can consume it.
  const used =
    await sql`update otp_codes set consumed_at = now() where id = ${row.id} and consumed_at is null returning id`;
  return used.length ? { ok: true } : { ok: false, error: 'This code was already used.' };
}
