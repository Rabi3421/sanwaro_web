import 'server-only';
import { appUrl } from './notify';

/**
 * Sanwaro's emails: one simple, branded layout (terracotta on cream) with a plain-text twin.
 * Inline styles and tables only, so it reads the same in Gmail, Outlook and phone apps.
 */

const C = {
  primary: '#B56F4A',
  dark: '#8A4F31',
  cream: '#FBF7F2',
  card: '#FFFFFF',
  text: '#2A211C',
  muted: '#6F625A',
  line: '#EADFD5',
};

export const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export interface EmailContent {
  /** Grey line some apps show next to the subject. */
  preheader: string;
  heading: string;
  greeting?: string;
  paragraphs: string[];
  /** Label / value rows in a box, e.g. Login ID. */
  details?: [string, string][];
  /** A quoted note from the reviewer. */
  quote?: string;
  button?: { label: string; url: string };
  /** Small text under the button. */
  after?: string[];
}

export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = (s: string) =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.text}">${esc(s)}</p>`;
  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;background:${C.cream};border-radius:12px">
        ${c.details
          .map(
            ([k, v]) =>
              `<tr><td style="padding:10px 16px;font-size:13px;color:${C.muted};width:38%">${esc(k)}</td><td style="padding:10px 16px;font-size:14px;font-weight:bold;color:${C.text}">${esc(v)}</td></tr>`
          )
          .join('')}
      </table>`
    : '';
  const quote = c.quote
    ? `<p style="margin:0 0 16px;padding:12px 16px;border-left:3px solid ${C.primary};background:${C.cream};font-size:15px;line-height:1.6;color:${C.text}">“${esc(c.quote)}”</p>`
    : '';
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="border-radius:999px;background:${C.primary}">
        <a href="${esc(c.button.url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">${esc(c.button.label)}</a>
      </td></tr></table>
      <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:${C.muted}">If the button doesn’t work, copy this link into your browser:<br><a href="${esc(c.button.url)}" style="color:${C.dark};word-break:break-all">${esc(c.button.url)}</a></p>`
    : '';
  const after = (c.after ?? [])
    .map(
      (s) =>
        `<p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:${C.muted}">${esc(s)}</p>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.cream};font-family:'DM Sans',Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream}">
<tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 6px 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:bold;color:${C.primary}">Sanwaro</td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:20px;padding:28px 26px">
      <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:${C.text}">${esc(c.heading)}</h1>
      ${c.greeting ? p(c.greeting) : ''}
      ${c.paragraphs.map(p).join('')}
      ${quote}${details}${button}${after}
    </td></tr>
    <tr><td style="padding:18px 6px;font-size:12px;line-height:1.6;color:${C.muted}">
      Sent by Sanwaro · <a href="${esc(appUrl('/'))}" style="color:${C.muted}">${esc(new URL(appUrl('/')).host)}</a><br>
      You got this email because of your salon account on Sanwaro.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const text = [
    c.heading,
    '',
    ...(c.greeting ? [c.greeting, ''] : []),
    ...c.paragraphs.flatMap((s) => [s, '']),
    ...(c.quote ? [`“${c.quote}”`, ''] : []),
    ...(c.details ?? []).map(([k, v]) => `${k}: ${v}`),
    ...(c.details?.length ? [''] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ''] : []),
    ...(c.after ?? []).flatMap((s) => [s, '']),
    '— Team Sanwaro',
  ].join('\n');
  return { html, text };
}
