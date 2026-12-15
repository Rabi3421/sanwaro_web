/** WhatsApp: fields, template parsing and labels shared by the server and the pages. */

export type WaCategory = 'MARKETING' | 'UTILITY';
export type WaTemplateStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAUSED';
export type WaMessageStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
export type AutomationKey =
  'BOOKING_CONFIRMED' | 'BOOKING_REMINDER' | 'RECEIPT' | 'PLAN_EXPIRY' | 'WIN_BACK';

/** Fields an owner can put in a campaign template; each is filled in per client. */
export const CAMPAIGN_FIELDS = [
  { key: 'first_name', label: 'First name', sample: 'Priya' },
  { key: 'client_name', label: 'Full name', sample: 'Priya Sharma' },
  { key: 'salon_name', label: 'Salon name', sample: 'Glow Salon' },
  { key: 'last_visit', label: 'Last visit', sample: '12 Oct' },
  { key: 'link', label: 'Booking link', sample: 'https://sanwaro.in/s/glow-salon' },
] as const;
export type CampaignField = (typeof CAMPAIGN_FIELDS)[number]['key'];

/** Samples for the built-in templates' fields too (Meta wants an example for each). */
export const FIELD_SAMPLES: Record<string, string> = {
  ...Object.fromEntries(CAMPAIGN_FIELDS.map((f) => [f.key, f.sample])),
  when: 'tomorrow at 4:30 pm',
  details: 'Haircut with Asha',
  bill_no: '128',
  amount: '₹650',
  plan: 'Gold membership',
  date: '20 Dec',
};

export interface ParsedBody {
  /** Body with {{1}}, {{2}}… in place of {field}, as Meta wants it. */
  meta: string;
  /** The fields in {{n}} order. */
  fields: string[];
  /** Fields used that we don't know. */
  unknown: string[];
}

/** Turns "Hi {first_name}" into Meta's "Hi {{1}}" and lists the fields in order. */
export function parseBody(
  body: string,
  known: readonly string[] = CAMPAIGN_FIELDS.map((f) => f.key)
): ParsedBody {
  const fields: string[] = [];
  const unknown: string[] = [];
  const meta = body.replace(/\{([a-z_]+)\}/g, (_, key: string) => {
    if (!known.includes(key)) {
      if (!unknown.includes(key)) unknown.push(key);
      return `{${key}}`;
    }
    let i = fields.indexOf(key);
    if (i < 0) {
      fields.push(key);
      i = fields.length - 1;
    }
    return `{{${i + 1}}}`;
  });
  return { meta, fields, unknown };
}

/** What's wrong with a message body, the way Meta would see it; null if fine. */
export function bodyProblem(body: string): string | null {
  const p = parseBody(body);
  if (p.unknown.length)
    return `{${p.unknown[0]}} isn’t a field we can fill in. Use ${CAMPAIGN_FIELDS.map((f) => `{${f.key}}`).join(', ')}.`;
  if (/^\{\{\d+\}\}/.test(p.meta) || /\{\{\d+\}\}[.!?]?$/.test(p.meta))
    return 'WhatsApp doesn’t allow a field at the very start or end. Add a word before or after it.';
  if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(p.meta)) return 'Put a word between two fields.';
  if (/\n{3,}/.test(body)) return 'Use at most one empty line in a row.';
  return null;
}

/** The message as the client will see it. */
export function renderBody(
  body: string,
  values: Record<string, string | number | null | undefined>
) {
  return body.replace(/\{([a-z_]+)\}/g, (m, key: string) =>
    values[key] === undefined || values[key] === null ? m : String(values[key])
  );
}

/**
 * Rough cost per message in India, in rupees (Meta's per-message rates, 2025). Shown as
 * "about" so owners can plan; the real charge is on Sanwaro's Meta bill.
 */
export const RATE_INR: Record<WaCategory, number> = { MARKETING: 0.79, UTILITY: 0.12 };
export const costLabel = (n: number, c: WaCategory) =>
  `about ₹${(n * RATE_INR[c]).toLocaleString('en-IN', { maximumFractionDigits: n * RATE_INR[c] < 10 ? 2 : 0 })}`;

export const TEMPLATE_STATUS: Record<WaTemplateStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'Draft', tone: 'bg-muted text-muted-foreground' },
  PENDING: { label: 'With Meta for review', tone: 'bg-warning-soft text-warning-foreground' },
  APPROVED: { label: 'Approved', tone: 'bg-success-soft text-success-foreground' },
  REJECTED: { label: 'Rejected', tone: 'bg-danger-soft text-danger-foreground' },
  PAUSED: { label: 'Paused by Meta', tone: 'bg-danger-soft text-danger-foreground' },
};

export const MESSAGE_STATUS: Record<WaMessageStatus, { label: string; tone: string }> = {
  QUEUED: { label: 'Waiting', tone: 'bg-muted text-muted-foreground' },
  SENT: { label: 'Sent', tone: 'bg-primary-soft text-primary-dark' },
  DELIVERED: { label: 'Delivered', tone: 'bg-success-soft text-success-foreground' },
  READ: { label: 'Read', tone: 'bg-success-soft text-success-foreground' },
  FAILED: { label: 'Failed', tone: 'bg-danger-soft text-danger-foreground' },
};

export const AUTOMATIONS: {
  key: AutomationKey;
  template: string;
  label: string;
  text: string;
  category: WaCategory;
}[] = [
  {
    key: 'BOOKING_CONFIRMED',
    template: 'sanwaro_booking_confirmed',
    label: 'Booking confirmed',
    text: 'When a client books online or you book them by phone.',
    category: 'UTILITY',
  },
  {
    key: 'BOOKING_REMINDER',
    template: 'sanwaro_booking_reminder',
    label: 'Booking reminder',
    text: 'About 3 hours before the visit, for bookings made earlier than that.',
    category: 'UTILITY',
  },
  {
    key: 'RECEIPT',
    template: 'sanwaro_receipt',
    label: 'Receipt after billing',
    text: 'The receipt link right after a bill is saved, with a request to rate the visit.',
    category: 'UTILITY',
  },
  {
    key: 'PLAN_EXPIRY',
    template: 'sanwaro_plan_expiry',
    label: 'Package or membership ending',
    text: 'A week before a client’s package or membership ends, with sessions left.',
    category: 'UTILITY',
  },
  {
    key: 'WIN_BACK',
    template: 'sanwaro_win_back',
    label: 'We miss you',
    text: 'Once when a regular becomes “at risk” (no visit for 45 days). Sent 10 am – 7 pm.',
    category: 'MARKETING',
  },
];

/** Words a client can reply with to stop or restart messages. */
export const STOP_WORDS = ['stop', 'unsubscribe', 'stop all', 'band karo', 'बंद'];
export const START_WORDS = ['start', 'subscribe', 'unstop'];
