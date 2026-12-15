import 'server-only';
import { sql } from './db';

/**
 * Outgoing SMS and email.
 *
 * Email goes out through the first provider that is set up:
 *   BREVO_API_KEY   Brevo (brevo.com). Can send from your own address, e.g. a Gmail, once you
 *                   confirm it under Senders; no domain needed.
 *   RESEND_API_KEY  Resend (resend.com). Needs a domain you own, verified in Resend.
 * EMAIL_FROM is the sender, e.g. "Sanwaro <hello@sanwaro.in>" (for Brevo: the confirmed
 * address). EMAIL_REPLY_TO is optional. Without a provider, emails are printed to the server
 * log (development) and kept in email_log as LOGGED.
 *
 * Every email is recorded in email_log. sendEmail never throws: a failed email must not undo
 * an approval or a sign-up; admins see it in the log and can resend.
 *
 * SMS: wire an Indian DLT-registered provider (e.g. MSG91) in sendSms().
 */
const isProd = () => process.env.NODE_ENV === 'production';

function logBox(kind: string, to: string, body: string) {
  console.info(`\n┌── [dev ${kind}] to ${to}\n│ ${body.split('\n').join('\n│ ')}\n└──\n`);
}

export async function sendSms(to: string, body: string): Promise<void> {
  if (!isProd()) return logBox('SMS', to, body);
  // TODO(launch): call the SMS provider (DLT template) here.
  throw new Error('SMS provider is not configured');
}

/** SMS that may fail without stopping what called it (notices, not login codes). */
export async function trySms(to: string | null | undefined, body: string): Promise<boolean> {
  if (!to) return false;
  try {
    await sendSms(to, body);
    return true;
  } catch (e) {
    console.error('sms not sent', (e as Error).message);
    return false;
  }
}

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** What it is, for the log (APPROVED, PASSWORD_RESET…). */
  kind?: string;
  userId?: string | null;
  applicationId?: string | null;
  createdBy?: string | null;
  /** One-time links in the message; hidden in the copy kept in production. */
  secrets?: string[];
}

export type EmailResult = { ok: true; status: 'SENT' | 'LOGGED' } | { ok: false; error: string };

export function emailProvider(): { name: 'brevo' | 'resend' | null; from: string | null } {
  const from = process.env.EMAIL_FROM?.trim() || null;
  if (process.env.BREVO_API_KEY) return { name: 'brevo', from };
  if (process.env.RESEND_API_KEY) return { name: 'resend', from };
  return { name: null, from };
}

/** "Sanwaro <hello@x.in>" → { name: 'Sanwaro', email: 'hello@x.in' } */
export function parseAddress(v: string): { name?: string; email: string } {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: v.trim() };
}

async function deliver(e: Email, html: string | undefined) {
  const p = emailProvider();
  if (!p.name) return { provider: null, id: null };
  const from = p.from ?? (p.name === 'resend' ? 'Sanwaro <onboarding@resend.dev>' : null);
  if (!from) throw new Error('Set EMAIL_FROM to the address you send from.');
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;
  let res: Response;
  if (p.name === 'brevo') {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY!,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: parseAddress(from),
        to: [{ email: e.to }],
        replyTo: replyTo ? parseAddress(replyTo) : undefined,
        subject: e.subject,
        textContent: e.text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } else {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [e.to],
        reply_to: replyTo,
        subject: e.subject,
        text: e.text,
        html,
      }),
      signal: AbortSignal.timeout(15000),
    });
  }
  const body = (await res.json().catch(() => ({}))) as {
    id?: string;
    messageId?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok)
    throw new Error(`${p.name} ${res.status}: ${body.message ?? body.error ?? res.statusText}`);
  return { provider: p.name, id: body.messageId ?? body.id ?? null };
}

export async function sendEmail(e: Email): Promise<EmailResult> {
  const hide = (s: string) =>
    isProd() ? (e.secrets ?? []).reduce((acc, x) => acc.split(x).join('[one-time link]'), s) : s;
  let status: 'SENT' | 'FAILED' | 'LOGGED' = 'LOGGED';
  let provider: string | null = null;
  let providerId: string | null = null;
  let error: string | null = null;
  try {
    const r = await deliver(e, e.html);
    if (r.provider) {
      status = 'SENT';
      provider = r.provider;
      providerId = r.id;
    } else if (isProd()) {
      status = 'FAILED';
      error = 'No email provider is set up (BREVO_API_KEY or RESEND_API_KEY).';
    } else logBox('EMAIL', e.to, `Subject: ${e.subject}\n\n${e.text}`);
  } catch (err) {
    status = 'FAILED';
    error = String((err as Error).message).slice(0, 500);
    console.error('email not sent', e.to, error);
  }
  try {
    await sql`
      insert into email_log (to_email, subject, kind, status, provider, provider_id, error, text_body,
                             html_body, user_id, application_id, created_by)
      values (${e.to}, ${e.subject}, ${e.kind ?? 'OTHER'}, ${status}, ${provider}, ${providerId}, ${error},
              ${hide(e.text)}, ${e.html ? hide(e.html) : null}, ${e.userId ?? null},
              ${e.applicationId ?? null}, ${e.createdBy ?? null})`;
  } catch (err) {
    console.error('email log failed', err);
  }
  return status === 'FAILED' ? { ok: false, error: error! } : { ok: true, status };
}

export function appUrl(path: string): string {
  return new URL(path, process.env.APP_URL ?? 'http://localhost:4028').toString();
}

/** People to tell about new salon applications: admins with an email, plus ADMIN_ALERT_EMAIL. */
export async function adminAlertRecipients(): Promise<string[]> {
  const rows = await sql<{ email: string }[]>`
    select email from users
    where platform_role in ('SUPER_ADMIN', 'EXECUTIVE') and status = 'ACTIVE' and email is not null`;
  const extra = (process.env.ADMIN_ALERT_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
  const seen = new Set<string>();
  return [...rows.map((r) => r.email), ...extra].filter((x) => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
