import 'server-only';
import net from 'node:net';
import tls from 'node:tls';
import { randomBytes } from 'node:crypto';
import os from 'node:os';

/**
 * Sanwaro's own email sender: speaks SMTP straight to the mail server of an account you own
 * (Gmail, Zoho, Outlook, your domain's mailbox). No outside service and no extra package.
 *
 *   SMTP_HOST  e.g. smtp.gmail.com
 *   SMTP_PORT  465 (TLS from the start, default) or 587 (STARTTLS)
 *   SMTP_USER  the full email address you sign in with
 *   SMTP_PASS  its password; for Gmail an "app password" (Google account → Security)
 *
 * Plain, unencrypted connections are refused, except when SMTP_TLS=off outside production
 * (only for a local test server).
 */

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  /** tls = encrypted from the start (465); starttls = upgrade after connecting (587);
   *  none = plain text, only for a local test server outside production. */
  mode: 'tls' | 'starttls' | 'none';
}

export interface OutgoingMail {
  from: { name?: string; email: string };
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
}

export function smtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, ''); // Google shows app passwords with spaces
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  const plain = process.env.SMTP_TLS === 'off' && process.env.NODE_ENV !== 'production';
  return { host, port, user, pass, mode: plain ? 'none' : port === 465 ? 'tls' : 'starttls' };
}

class SmtpError extends Error {}

/** No line breaks in headers, so nobody can add their own (header injection). */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

/** RFC 2047: non-English text in a header (subject, name) as UTF-8 base64. */
function encodeWord(s: string) {
  const clean = oneLine(s);
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function address(a: { name?: string; email: string }) {
  const email = oneLine(a.email);
  if (!a.name) return `<${email}>`;
  const name = encodeWord(a.name);
  return name.startsWith('=?')
    ? `${name} <${email}>`
    : `"${name.replace(/["\\]/g, '')}" <${email}>`;
}

/** Base64 in 76-character lines: safe for any language and never starts a line with a dot. */
const b64 = (s: string) =>
  Buffer.from(s, 'utf8')
    .toString('base64')
    .replace(/.{1,76}/g, '$&\r\n')
    .trimEnd();

export function buildMessage(m: OutgoingMail): { data: string; messageId: string } {
  const domain = m.from.email.split('@')[1] ?? 'localhost';
  const messageId = `<${randomBytes(12).toString('hex')}@${oneLine(domain)}>`;
  const boundary = `sanwaro-${randomBytes(12).toString('hex')}`;
  const headers = [
    `From: ${address(m.from)}`,
    `To: <${oneLine(m.to)}>`,
    ...(m.replyTo ? [`Reply-To: <${oneLine(m.replyTo)}>`] : []),
    `Subject: ${encodeWord(m.subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
  ];
  const part = (type: string, body: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      'Content-Transfer-Encoding: base64',
      '',
      b64(body),
    ].join('\r\n');
  const body = m.html
    ? [
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        part('text/plain', m.text),
        part('text/html', m.html),
        `--${boundary}--`,
      ].join('\r\n')
    : [
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        b64(m.text),
      ].join('\r\n');
  return { data: `${headers.join('\r\n')}\r\n${body}`, messageId };
}

/** One SMTP conversation: reads replies line by line, a reply ends at "250 " (space). */
class Conversation {
  private buf = '';
  private waiting: ((r: { code: number; text: string }) => void) | null = null;
  private failed: ((e: Error) => void) | null = null;
  private lines: string[] = [];
  /** Replies that came before anyone asked (e.g. the greeting). */
  private early: { code: number; text: string }[] = [];

  constructor(public socket: net.Socket | tls.TLSSocket) {
    this.attach(socket);
  }

  attach(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => {
      this.buf += chunk;
      let i: number;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, '');
        this.buf = this.buf.slice(i + 1);
        this.lines.push(line);
        if (/^\d{3}(?: |$)/.test(line)) {
          const r = { code: Number(line.slice(0, 3)), text: this.lines.join('\n') };
          this.lines = [];
          const w = this.waiting;
          this.waiting = null;
          this.failed = null;
          if (w) w(r);
          else this.early.push(r);
        }
      }
    });
    socket.on('error', (e) => this.failed?.(e));
    socket.on('close', () =>
      this.failed?.(new SmtpError('The mail server closed the connection.'))
    );
  }

  reply(): Promise<{ code: number; text: string }> {
    const ready = this.early.shift();
    if (ready) return Promise.resolve(ready);
    return new Promise((resolve, reject) => {
      this.waiting = resolve;
      this.failed = reject;
    });
  }

  async send(line: string, expect: number[], what: string) {
    const r = this.reply();
    this.socket.write(line + '\r\n');
    return this.check(await r, expect, what);
  }

  check(r: { code: number; text: string }, expect: number[], what: string) {
    if (!expect.includes(r.code))
      throw new SmtpError(`${what}: ${r.text.replace(/\n/g, ' ').slice(0, 300)}`);
    return r;
  }
}

function connect(c: SmtpConfig, timeoutMs: number): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const socket =
      c.mode === 'tls'
        ? tls.connect({ host: c.host, port: c.port, servername: c.host })
        : net.connect({ host: c.host, port: c.port });
    socket.setTimeout(timeoutMs, () =>
      socket.destroy(new SmtpError('The mail server took too long.'))
    );
    socket.once(c.mode === 'tls' ? 'secureConnect' : 'connect', () => resolve(socket));
    socket.once('error', reject);
  });
}

function upgrade(socket: net.Socket, host: string, timeoutMs: number): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    socket.removeAllListeners('data');
    socket.removeAllListeners('error');
    socket.removeAllListeners('close');
    const secure = tls.connect({ socket, servername: host });
    secure.setTimeout(timeoutMs, () =>
      secure.destroy(new SmtpError('The mail server took too long.'))
    );
    secure.once('secureConnect', () => resolve(secure));
    secure.once('error', reject);
  });
}

/** Sends one email. Returns the Message-ID. Throws with the server's own words on failure. */
export async function smtpSend(m: OutgoingMail, c: SmtpConfig, timeoutMs = 20000): Promise<string> {
  const helo = oneLine(os.hostname() || 'localhost').replace(/[^A-Za-z0-9.-]/g, '') || 'localhost';
  let socket: net.Socket | tls.TLSSocket | null = null;
  try {
    socket = await connect(c, timeoutMs);
    const s = new Conversation(socket);
    s.check(await s.reply(), [220], 'Mail server greeting');
    let ehlo = await s.send(`EHLO ${helo}`, [250], 'Hello');

    if (c.mode === 'starttls') {
      if (!/STARTTLS/i.test(ehlo.text))
        throw new SmtpError('The mail server does not offer encryption (STARTTLS) on this port.');
      await s.send('STARTTLS', [220], 'Start encryption');
      const secure = await upgrade(socket as net.Socket, c.host, timeoutMs);
      socket = secure;
      s.attach(secure);
      ehlo = await s.send(`EHLO ${helo}`, [250], 'Hello');
    }

    if (/AUTH[ =][^\n]*PLAIN/i.test(ehlo.text)) {
      const token = Buffer.from(`\0${c.user}\0${c.pass}`, 'utf8').toString('base64');
      await s.send(`AUTH PLAIN ${token}`, [235], 'Sign in');
    } else {
      await s.send('AUTH LOGIN', [334], 'Sign in');
      await s.send(Buffer.from(c.user).toString('base64'), [334], 'Sign in');
      await s.send(Buffer.from(c.pass).toString('base64'), [235], 'Sign in');
    }

    await s.send(`MAIL FROM:<${oneLine(m.from.email)}>`, [250], 'Sender');
    await s.send(`RCPT TO:<${oneLine(m.to)}>`, [250, 251], 'Recipient');
    await s.send('DATA', [354], 'Start message');
    const { data, messageId } = buildMessage(m);
    // Dot-stuffing: a line starting with "." gets another one (headers; bodies are base64).
    const stuffed = data.replace(/\r\n\./g, '\r\n..');
    await s.send(`${stuffed}\r\n.`, [250], 'Message');
    s.socket.write('QUIT\r\n');
    return messageId;
  } finally {
    socket?.end();
    setTimeout(() => socket?.destroy(), 1000).unref?.();
  }
}

export { SmtpError };
