import 'server-only';
import { emailProvider, parseAddress } from './notify';
import { hit } from './rate-limit';
import { smtpConfig, smtpSend } from './smtp';

/**
 * Emails the founder when the live site hits an unexpected error. The same problem is sent at
 * most once an hour, and never more than 10 emails an hour in total. The full error is always in
 * the host's log; the email leaves out anything that could identify a customer.
 * Set ERROR_ALERT_EMAIL (or ADMIN_ALERT_EMAIL), plus the SMTP settings.
 */

/** Emails, phone numbers, ids and quoted values are blanked: error text can repeat user input. */
export const redact = (s: string) =>
  s
    .replace(/[^\s@"'(]+@[^\s@"')]+/g, '[email]')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '[id]')
    .replace(/\+?\d[\d\s-]{6,}\d/g, '[number]')
    .replace(/"[^"]{0,200}"/g, '"…"')
    .slice(0, 500);

export function buildAlert(err: unknown, where: string, at = new Date()) {
  const e = err as {
    name?: string;
    message?: string;
    stack?: string;
    digest?: string;
    code?: string;
  };
  const what = redact(String(e?.message ?? err).split('\n')[0]);
  const frames = String(e?.stack ?? '')
    .split('\n')
    .filter((l) => /^\s+at /.test(l))
    .slice(0, 6)
    .map((l) => redact(l.trim()));
  return {
    key: `${where}|${e?.name}|${e?.code ?? ''}|${what}`,
    subject: `Sanwaro error: ${where}`,
    text: [
      `Where: ${where}`,
      `What: ${e?.name ?? 'Error'}${e?.code ? ` (${e.code})` : ''}: ${what}`,
      `When: ${at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (India)`,
      ...(e?.digest ? [`Reference: ${e.digest}`] : []),
      '',
      ...frames,
      '',
      'The same error is not emailed again for an hour. The full error is in the hosting log.',
    ].join('\n'),
  };
}

const HOUR = 3600;
const recent = new Map<string, number>();

/** Also works when the database is what broke: then this copy of the app remembers by itself. */
async function maySend(key: string) {
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now) return false;
  if (recent.size > 200) recent.clear();
  recent.set(key, now + HOUR * 1000);
  try {
    return (await hit(`alert:${key}`, 1, HOUR)).ok && (await hit('alert-total', 10, HOUR)).ok;
  } catch {
    return true;
  }
}

export async function reportError(err: unknown, where: string): Promise<void> {
  if (process.env.NODE_ENV !== 'production') return;
  try {
    const to = (process.env.ERROR_ALERT_EMAIL || process.env.ADMIN_ALERT_EMAIL || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const smtp = smtpConfig();
    if (!to.length || !smtp) return;
    const alert = buildAlert(err, where);
    if (!(await maySend(alert.key))) return;
    const from = parseAddress(emailProvider().from!);
    for (const address of to)
      await smtpSend({ from, to: address, subject: alert.subject, text: alert.text }, smtp);
  } catch (e) {
    console.error('error alert not sent', (e as Error).message);
  }
}
