import 'server-only';

/**
 * Outgoing SMS and email. In development nothing is sent: messages are printed
 * to the server log. Production providers plug in here only.
 *   Email: set RESEND_API_KEY and EMAIL_FROM (e.g. "Sanwaro <hello@sanwaro.in>").
 *   SMS:   wire an Indian DLT-registered provider (e.g. MSG91) in sendSms().
 */
const isProd = process.env.NODE_ENV === 'production';

function logBox(kind: string, to: string, body: string) {
  console.info(`\n┌── [dev ${kind}] to ${to}\n│ ${body.split('\n').join('\n│ ')}\n└──\n`);
}

export async function sendSms(to: string, body: string): Promise<void> {
  if (!isProd) return logBox('SMS', to, body);
  // TODO(launch): call the SMS provider (DLT template) here.
  throw new Error('SMS provider is not configured');
}

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (isProd) throw new Error('Email provider is not configured');
    return logBox('EMAIL', email.to, `Subject: ${email.subject}\n\n${email.text}`);
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? 'Sanwaro <onboarding@resend.dev>',
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text()}`);
}

export function appUrl(path: string): string {
  return new URL(path, process.env.APP_URL ?? 'http://localhost:4028').toString();
}
