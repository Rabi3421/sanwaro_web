import 'server-only';
import { sql } from './db';
import { smtpConfig, smtpSend } from './smtp';

/**
 * Outgoing SMS and email.
 *
 * Email is sent by Sanwaro itself (./smtp.ts) through the mail server of an account you own,
 * e.g. your Gmail: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM
 * ("Sanwaro <you@gmail.com>"; defaults to SMTP_USER). EMAIL_REPLY_TO is optional.
 * Without them, emails are printed to the server log (development) and kept as LOGGED.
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
  /** Sender name shown instead of EMAIL_FROM's, e.g. "Raju Hair Studio via Sanwaro". */
  fromName?: string;
  /** Where replies go, e.g. the salon's own email. */
  replyTo?: string | null;
}

export type EmailResult = { ok: true; status: 'SENT' | 'LOGGED' } | { ok: false; error: string };

export function emailProvider(): { name: 'smtp' | null; from: string | null; host: string | null } {
  const c = smtpConfig();
  const from = process.env.EMAIL_FROM?.trim() || (c ? `Sanwaro <${c.user}>` : null);
  return { name: c ? 'smtp' : null, from, host: c?.host ?? null };
}

/** "Sanwaro <hello@x.in>" → { name: 'Sanwaro', email: 'hello@x.in' } */
export function parseAddress(v: string): { name?: string; email: string } {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: v.trim() };
}

async function deliver(e: Email, html: string | undefined) {
  const c = smtpConfig();
  if (!c) return { provider: null, id: null };
  const p = emailProvider();
  const id = await smtpSend(
    {
      from: { ...parseAddress(p.from!), ...(e.fromName ? { name: e.fromName } : {}) },
      to: e.to,
      replyTo: e.replyTo?.trim() || process.env.EMAIL_REPLY_TO?.trim() || undefined,
      subject: e.subject,
      text: e.text,
      html,
    },
    c
  );
  return { provider: `smtp:${c.host}`, id };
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
      error = 'Email isn’t set up (SMTP_HOST, SMTP_USER, SMTP_PASS).';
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
