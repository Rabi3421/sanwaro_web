import 'server-only';
import QRCode from 'qrcode';
import { sql } from '../db';
import { audit } from '../audit';
import { clientInfo } from '../request';
import { clearHits, hit } from '../rate-limit';
import { decryptSecret, encryptSecret, hashToken } from '../crypto';
import { markSessionVerified, type SessionUser } from './session';
import {
  groupKey,
  newRecoveryCodes,
  newTotpSecret,
  normalizeRecoveryCode,
  otpauthUri,
  verifyTotp,
} from './totp';

/** Two-step sign-in for admins: an authenticator app code on every new sign-in. */

const MAX_TRIES = 5;

export type TwoStepResult = { ok: true } | { ok: false; error: string };

/** The key to scan. Kept between page loads until confirmed, so a reload doesn't break a scan. */
export async function setupDetails(user: SessionUser) {
  const [row] = await sql<{ pending: string | null }[]>`
    select totp_pending_secret as pending from users where id = ${user.id}`;
  let secret = row?.pending ? decryptSecret(row.pending) : null;
  if (!secret) {
    secret = newTotpSecret();
    await sql`update users set totp_pending_secret = ${encryptSecret(secret)} where id = ${user.id}`;
  }
  const uri = otpauthUri(secret, user.email ?? user.phone);
  const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220, errorCorrectionLevel: 'M' });
  return { key: groupKey(secret), qr };
}

/** Counts a try before the code is checked, so guesses sent together can't pass the limit. */
async function tooManyTries(userId: string) {
  return !(await hit(`2fa:${userId}`, MAX_TRIES, 15 * 60)).ok;
}

async function logFail(userId: string) {
  const { ip } = await clientInfo();
  await audit({
    actorId: userId,
    action: 'auth.2fa_failed',
    targetType: 'user',
    targetId: userId,
    ip,
  });
}

const LOCKED = 'Too many wrong codes. Wait 15 minutes and try again.';

async function storeRecoveryCodes(userId: string) {
  const codes = newRecoveryCodes();
  await sql.begin(async (tx) => {
    await tx`delete from recovery_codes where user_id = ${userId}`;
    for (const c of codes)
      await tx`insert into recovery_codes (user_id, code_hash) values (${userId}, ${hashToken(c)})`;
  });
  return codes;
}

/** Confirms the first code from the app, turns two-step on, and returns recovery codes. */
export async function confirmSetup(
  user: SessionUser,
  code: string
): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
  if (user.totpEnabled) return { ok: false, error: 'Two-step sign-in is already on.' };
  if (await tooManyTries(user.id)) return { ok: false, error: LOCKED };
  const [row] = await sql<{ pending: string | null }[]>`
    select totp_pending_secret as pending from users where id = ${user.id}`;
  const secret = row?.pending ? decryptSecret(row.pending) : null;
  if (!secret) return { ok: false, error: 'This setup expired. Reload the page and scan again.' };
  const step = verifyTotp(secret, code);
  if (step === null) {
    await logFail(user.id);
    return {
      ok: false,
      error: 'That code didn’t match. Check the time on your phone and try the newest code.',
    };
  }
  await sql`
    update users set totp_secret = ${encryptSecret(secret)}, totp_pending_secret = null,
      totp_enabled_at = now(), totp_last_step = ${step}
    where id = ${user.id}`;
  // Other sessions signed in before two-step existed: end them.
  await sql`delete from sessions where user_id = ${user.id} and id <> ${user.sessionId}`;
  await clearHits(`2fa:${user.id}`);
  await markSessionVerified(user.sessionId);
  const codes = await storeRecoveryCodes(user.id);
  const { ip } = await clientInfo();
  await audit({
    actorId: user.id,
    action: 'auth.2fa_enabled',
    targetType: 'user',
    targetId: user.id,
    ip,
  });
  return { ok: true, codes };
}

/** The check on each new sign-in: a code from the app, or a one-time recovery code. */
export async function verifySecondStep(
  user: SessionUser,
  input: string,
  kind: 'app' | 'recovery'
): Promise<TwoStepResult & { remaining?: number }> {
  if (!user.totpEnabled) return { ok: false, error: 'Two-step sign-in is not set up.' };
  if (await tooManyTries(user.id)) return { ok: false, error: LOCKED };
  const { ip } = await clientInfo();

  if (kind === 'recovery') {
    const [used] = await sql<{ id: string }[]>`
      update recovery_codes set used_at = now()
      where id = (select id from recovery_codes
                  where user_id = ${user.id} and used_at is null
                    and code_hash = ${hashToken(normalizeRecoveryCode(input))} limit 1)
      returning id`;
    if (!used) {
      await logFail(user.id);
      return { ok: false, error: 'That recovery code is wrong or already used.' };
    }
    await clearHits(`2fa:${user.id}`);
    await markSessionVerified(user.sessionId);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from recovery_codes where user_id = ${user.id} and used_at is null`;
    await audit({
      actorId: user.id,
      action: 'auth.2fa_recovery_used',
      targetType: 'user',
      targetId: user.id,
      meta: { remaining: n },
      ip,
    });
    return { ok: true, remaining: n };
  }

  const [row] = await sql<{ secret: string | null; last: string | null }[]>`
    select totp_secret as secret, totp_last_step as last from users where id = ${user.id}`;
  const secret = row?.secret ? decryptSecret(row.secret) : null;
  if (!secret)
    return { ok: false, error: 'Two-step sign-in needs to be set up again. Ask a super admin.' };
  const step = verifyTotp(secret, input, row.last == null ? null : Number(row.last));
  if (step === null) {
    await logFail(user.id);
    return {
      ok: false,
      error: 'That code didn’t match. Use the newest 6-digit code from your app.',
    };
  }
  // Only accept a step once, even if two requests race.
  const [ok] = await sql`
    update users set totp_last_step = ${step}
    where id = ${user.id} and (totp_last_step is null or totp_last_step < ${step}) returning id`;
  if (!ok) return { ok: false, error: 'That code was just used. Wait for the next one.' };
  await clearHits(`2fa:${user.id}`);
  await markSessionVerified(user.sessionId);
  await audit({
    actorId: user.id,
    action: 'auth.2fa_passed',
    targetType: 'user',
    targetId: user.id,
    ip,
  });
  return { ok: true };
}

export async function recoveryCodesLeft(userId: string) {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from recovery_codes where user_id = ${userId} and used_at is null`;
  return n;
}

/** New set of recovery codes (old ones stop working). Needs a fresh app code. */
export async function regenerateRecoveryCodes(
  user: SessionUser,
  code: string
): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
  if (!user.totpEnabled || !user.mfaVerified) return { ok: false, error: 'Sign in again first.' };
  if (await tooManyTries(user.id)) return { ok: false, error: LOCKED };
  const [row] = await sql<{ secret: string | null; last: string | null }[]>`
    select totp_secret as secret, totp_last_step as last from users where id = ${user.id}`;
  const secret = row?.secret ? decryptSecret(row.secret) : null;
  const step = secret ? verifyTotp(secret, code, row.last == null ? null : Number(row.last)) : null;
  if (step === null) {
    await logFail(user.id);
    return {
      ok: false,
      error: 'That code didn’t match. Use the newest 6-digit code from your app.',
    };
  }
  await sql`update users set totp_last_step = ${step} where id = ${user.id}`;
  await clearHits(`2fa:${user.id}`);
  const codes = await storeRecoveryCodes(user.id);
  const { ip } = await clientInfo();
  await audit({
    actorId: user.id,
    action: 'auth.2fa_codes_renewed',
    targetType: 'user',
    targetId: user.id,
    ip,
  });
  return { ok: true, codes };
}
