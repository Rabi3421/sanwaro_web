import 'server-only';
import { adminAlertRecipients, appUrl, sendEmail, type EmailResult } from './notify';
import { renderEmail } from './emails';
import { formatPhone } from './phone';
import { SALON_CATEGORIES, type Application } from '@/lib/onboarding';

/** The emails of a salon's journey onto Sanwaro, from sign-up to first login. */

export const ACTIVATION_HOURS = 48;
export const RESET_MINUTES = 60;

const first = (name: string | null) => (name ?? '').trim().split(/\s+/)[0] || 'there';
const category = (v: string | null) => SALON_CATEGORIES.find((c) => c.value === v)?.label ?? '—';

/** To the owner, right after they submit (or resubmit). */
export async function mailApplicationReceived(app: Application, userId: string, again: boolean) {
  if (!app.ownerEmail) return;
  const { html, text } = renderEmail({
    preheader: `Ref ${app.refCode}. We’ll verify your shop within 2 working days.`,
    heading: again ? 'We got your changes' : 'We got your application',
    greeting: `Hi ${first(app.ownerName)},`,
    paragraphs: [
      again
        ? `Thanks for updating ${app.salonName}. Our team will look at it again shortly.`
        : `Thanks for putting ${app.salonName} on Sanwaro. Our team will verify your shop, usually within 2 working days. We may call you on ${formatPhone(app.phone)}.`,
      'When it’s approved, we’ll email you a link to set your password and open your salon dashboard.',
    ],
    details: [
      ['Reference', app.refCode],
      ['Salon', `${app.salonName}, ${app.city}`],
    ],
    button: { label: 'See your application', url: appUrl('/partner/register') },
  });
  await sendEmail({
    to: app.ownerEmail,
    subject: again
      ? `We got your changes — ${app.refCode}`
      : `We got your Sanwaro application — ${app.refCode}`,
    text,
    html,
    kind: again ? 'APPLICATION_RESUBMITTED' : 'APPLICATION_RECEIVED',
    userId,
    applicationId: app.id,
  });
}

/** To super admins and executives (and ADMIN_ALERT_EMAIL): a salon is waiting. */
export async function mailAdminsNewApplication(app: Application, again: boolean) {
  const to = await adminAlertRecipients();
  const link = appUrl(`/admin/applications/${app.id}`);
  for (const email of to) {
    const { html, text } = renderEmail({
      preheader: `${app.salonName}, ${app.city} — ${app.refCode}`,
      heading: again ? 'An application was updated' : 'New salon application',
      paragraphs: [
        again
          ? `${app.ownerName} changed ${app.salonName} as asked. It’s waiting for review again.`
          : `${app.salonName} in ${app.city} wants to join Sanwaro. It’s waiting for verification.`,
      ],
      details: [
        ['Reference', app.refCode],
        ['Salon', `${app.salonName} (${category(app.category)})`],
        ['Where', [app.address, app.city, app.pincode].filter(Boolean).join(', ')],
        ['Owner', `${app.ownerName} · ${formatPhone(app.phone)}`],
        ['Email', app.ownerEmail ?? '—'],
        ['Services', String(app.services.length)],
        ['Photos', String(app.photos.length)],
      ],
      button: { label: 'Review application', url: link },
    });
    await sendEmail({
      to: email,
      subject: `${again ? 'Updated' : 'New'} salon application: ${app.salonName}, ${app.city}`,
      text,
      html,
      kind: 'APPLICATION_ALERT',
      applicationId: app.id,
    });
  }
  return to.length;
}

export async function mailChangesNeeded(
  a: {
    id: string;
    refCode: string;
    ownerName: string | null;
    salonName: string | null;
    email: string;
    userId: string;
  },
  note: string,
  by: string
) {
  const { html, text } = renderEmail({
    preheader: 'A small change is needed before we can approve your salon.',
    heading: 'One small change, please',
    greeting: `Hi ${first(a.ownerName)},`,
    paragraphs: [`We checked ${a.salonName} and need a small change before we can approve it:`],
    quote: note,
    button: { label: 'Update your application', url: appUrl('/partner/register') },
    after: ['Sign in with your mobile number to make the change, then send it again.'],
  });
  return sendEmail({
    to: a.email,
    subject: `Action needed on your Sanwaro application ${a.refCode}`,
    text,
    html,
    kind: 'CHANGES_NEEDED',
    userId: a.userId,
    applicationId: a.id,
    createdBy: by,
  });
}

export async function mailRejected(
  a: {
    id: string;
    refCode: string;
    ownerName: string | null;
    salonName: string | null;
    email: string;
    userId: string;
  },
  note: string,
  by: string
) {
  const { html, text } = renderEmail({
    preheader: `About your application ${a.refCode}`,
    heading: 'We couldn’t approve your salon',
    greeting: `Hi ${first(a.ownerName)},`,
    paragraphs: [`We’re sorry, we couldn’t approve ${a.salonName} on Sanwaro.`],
    quote: note,
    button: { label: 'Apply again', url: appUrl('/partner/register') },
    after: ['If things change, you’re welcome to apply again.'],
  });
  return sendEmail({
    to: a.email,
    subject: `Your Sanwaro application ${a.refCode}`,
    text,
    html,
    kind: 'REJECTED',
    userId: a.userId,
    applicationId: a.id,
    createdBy: by,
  });
}

/**
 * The approval: with a one-time link to set a password, or, if the owner already has one,
 * a link to sign in.
 */
export async function mailApproved(
  a: {
    applicationId: string | null;
    userId: string;
    email: string;
    ownerName: string | null;
    salonName: string;
    slug: string | null;
    activationToken: string | null;
    resent?: boolean;
  },
  by: string | null
): Promise<EmailResult> {
  const link = a.activationToken ? appUrl(`/activate/${a.activationToken}`) : appUrl('/login');
  const { html, text } = renderEmail({
    preheader: a.activationToken
      ? 'Set your password to open your salon dashboard.'
      : 'Sign in to your salon dashboard.',
    heading: a.resent ? 'Your Sanwaro login' : `${a.salonName} is approved 🎉`,
    greeting: `Hi ${first(a.ownerName)},`,
    paragraphs: [
      a.resent
        ? `Here is your login for ${a.salonName} on Sanwaro.`
        : `Good news: our team verified ${a.salonName} and it’s now live on Sanwaro. Customers can find you and book.`,
      a.activationToken
        ? 'Set your password to open your dashboard, where you manage bookings, walk-ins, billing and your team.'
        : 'Sign in to your dashboard to manage bookings, walk-ins, billing and your team.',
    ],
    details: [
      ['Login ID', a.email],
      ...(a.slug ? ([['Your page', appUrl(`/s/${a.slug}`)]] as [string, string][]) : []),
    ],
    button: {
      label: a.activationToken ? 'Set password & open dashboard' : 'Sign in',
      url: link,
    },
    after: [
      ...(a.activationToken
        ? [
            `This link works once and expires in ${ACTIVATION_HOURS} hours. If it expires, use “Forgot password” on the sign-in page with this email.`,
          ]
        : []),
      'You can also always sign in with your mobile number and a one-time code.',
    ],
  });
  return sendEmail({
    to: a.email,
    subject: a.resent
      ? `Your Sanwaro login for ${a.salonName}`
      : `${a.salonName} is approved on Sanwaro`,
    text,
    html,
    kind: a.resent ? 'LOGIN_RESENT' : 'APPROVED',
    userId: a.userId,
    applicationId: a.applicationId,
    createdBy: by,
    secrets: a.activationToken ? [a.activationToken] : [],
  });
}

export async function mailPasswordReset(
  u: { userId: string; email: string; name: string | null },
  token: string
) {
  const { html, text } = renderEmail({
    preheader: `Set a new password. The link expires in ${RESET_MINUTES} minutes.`,
    heading: 'Set a new password',
    greeting: `Hi ${first(u.name)},`,
    paragraphs: ['Someone (hopefully you) asked to set a new password for your Sanwaro account.'],
    details: [['Login ID', u.email]],
    button: { label: 'Set a new password', url: appUrl(`/reset-password/${token}`) },
    after: [
      `The link works once and expires in ${RESET_MINUTES} minutes.`,
      'If you didn’t ask for this, ignore this email: your password stays the same.',
    ],
  });
  return sendEmail({
    to: u.email,
    subject: 'Set a new Sanwaro password',
    text,
    html,
    kind: 'PASSWORD_RESET',
    userId: u.userId,
    secrets: [token],
  });
}

export async function mailTest(to: string, by: string) {
  const { html, text } = renderEmail({
    preheader: 'Your email setup works.',
    heading: 'Test email',
    paragraphs: [
      'If you can read this, Sanwaro can send email from this address. Owners will get their approval and login emails.',
    ],
  });
  return sendEmail({ to, subject: 'Sanwaro test email', text, html, kind: 'TEST', createdBy: by });
}

/**
 * A new team member's login, sent for the salon ("<Salon> via Sanwaro", replies to the salon).
 * With a one-time link to set a password, or, if they already have one, a sign-in link.
 */
export async function mailStaffInvite(m: {
  salonId: string;
  salonName: string;
  replyTo: string | null;
  userId: string;
  email: string;
  name: string;
  jobTitle: string;
  staffCode: string | null;
  token: string | null;
  resent?: boolean;
  by: string;
}) {
  const link = m.token ? appUrl(`/activate/${m.token}`) : appUrl('/login');
  const { html, text } = renderEmail({
    preheader: m.token
      ? `Set your password to open your ${m.salonName} staff dashboard.`
      : `You’re on the ${m.salonName} team on Sanwaro.`,
    heading: m.resent ? `Your ${m.salonName} login` : `Welcome to ${m.salonName}`,
    greeting: `Hi ${first(m.name)},`,
    paragraphs: [
      `${m.salonName} has added you to their team on Sanwaro as ${m.jobTitle}.`,
      'From your staff dashboard you can see your customers for the day, your bookings, client notes and your earnings.',
    ],
    details: [
      ['Login ID', m.email],
      ...(m.staffCode ? ([['Staff ID', m.staffCode]] as [string, string][]) : []),
    ],
    button: { label: m.token ? 'Set password & open dashboard' : 'Sign in', url: link },
    after: [
      ...(m.token
        ? [
            `This link works once and expires in ${ACTIVATION_HOURS} hours. If it expires, use “Forgot password” on the sign-in page, or ask ${m.salonName} to send it again.`,
          ]
        : []),
      'You can also sign in with your mobile number and a one-time code. Your Staff ID and PIN (from the salon) work too.',
      `Questions? Just reply to this email to reach ${m.salonName}.`,
    ],
  });
  return sendEmail({
    to: m.email,
    subject: m.resent
      ? `Your ${m.salonName} login`
      : `You’re on the ${m.salonName} team — your login`,
    text,
    html,
    kind: m.resent ? 'STAFF_INVITE_RESENT' : 'STAFF_INVITE',
    userId: m.userId,
    createdBy: m.by,
    secrets: m.token ? [m.token] : [],
    fromName: `${m.salonName} via Sanwaro`,
    replyTo: m.replyTo,
  });
}
