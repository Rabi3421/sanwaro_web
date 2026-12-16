import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { hashPassword, hashToken, randomDigits, randomToken } from './crypto';
import { normalizeIndianPhone } from './phone';
import { appUrl, trySms } from './notify';
import { audit } from './audit';
import { ACTIVATION_HOURS, mailStaffInvite } from './onboarding-mail';
import { isEmail } from '@/lib/staff';
import { getEntitlements } from './entitlements';
import { syncTeam } from './subscription';

export type StaffRole = 'RECEPTION' | 'STAFF';
import type { PayType } from '@/lib/pay';

export interface StaffMember {
  userId: string;
  name: string;
  phone: string;
  role: StaffRole;
  jobTitle: string;
  email: string | null;
  servesCustomers: boolean;
  /** Has set a password (activated an emailed login). */
  hasPassword: boolean;
  invitedAt: Date | null;
  commissionPct: number;
  payType: PayType;
  monthlySalary: number;
  staffCode: string | null;
  hasPin: boolean;
  active: boolean;
  removedAt: Date | null;
  /** Paused because the plan allows fewer people (back on Pro). */
  planPaused: boolean;
  planKeep: boolean;
  lastLoginAt: Date | null;
  addedAt: Date;
}

const staffFields = z.object({
  name: z.string().trim().min(2, 'Enter their name').max(60),
  phone: z.string().trim().min(1, 'Enter their mobile number'),
  role: z.enum(['RECEPTION', 'STAFF'], { message: 'Pick what they can open' }),
  jobTitle: z.string().trim().min(2, 'Enter their job title').max(40, 'Keep the title short'),
  servesCustomers: z.boolean().default(true),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .optional()
    .transform((v) => v || '')
    .refine((v) => v === '' || isEmail(v), 'Enter a valid email, or leave it empty'),
  payType: z.enum(['COMMISSION', 'SALARY', 'SALARY_PLUS_COMMISSION'], {
    message: 'Pick how they are paid',
  }),
  commissionPct: z
    .number({ message: 'Enter a number from 0 to 100' })
    .min(0, 'Enter a number from 0 to 100')
    .max(100, 'Enter a number from 0 to 100'),
  monthlySalary: z
    .number({ message: 'Enter the monthly salary' })
    .int('Whole rupees only')
    .min(0, 'Enter the monthly salary')
    .max(1000000, 'That looks too high'),
});

type PayFields = Pick<z.infer<typeof staffFields>, 'payType' | 'commissionPct' | 'monthlySalary'>;

/** The pay type decides which numbers count; the other one is stored as 0. */
function checkPay<T extends PayFields>(d: T, ctx: z.RefinementCtx): T {
  const salaried = d.payType !== 'COMMISSION';
  const commissioned = d.payType !== 'SALARY';
  if (salaried && d.monthlySalary <= 0)
    ctx.addIssue({ code: 'custom', path: ['monthlySalary'], message: 'Enter the monthly salary' });
  if (commissioned && d.commissionPct <= 0)
    ctx.addIssue({
      code: 'custom',
      path: ['commissionPct'],
      message: 'Enter a commission from 1 to 100',
    });
  return {
    ...d,
    monthlySalary: salaried ? d.monthlySalary : 0,
    commissionPct: commissioned ? d.commissionPct : 0,
  };
}

export const staffInput = staffFields.transform(checkPay);
export const staffUpdate = staffFields
  .pick({
    name: true,
    role: true,
    jobTitle: true,
    servesCustomers: true,
    payType: true,
    commissionPct: true,
    monthlySalary: true,
  })
  .transform(checkPay);

export type StaffResult<T = object> =
  ({ ok: true } & T) | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Credentials shown to the owner exactly once, for the staff member's backup login. */
export interface BackupLogin {
  staffCode: string;
  pin: string;
}

/** For the Team page: how many people the plan allows and which access it can give. */
export async function teamAllowance(salonId: string) {
  const e = await getEntitlements(salonId);
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from salon_members
    where salon_id = ${salonId} and role <> 'OWNER' and removed_at is null and active`;
  return {
    used: n,
    max: e.rules.maxStaff,
    frontDesk: e.rules.staffAccess.includes('RECEPTION'),
    pro: e.pro,
  };
}

export async function listStaff(salonId: string): Promise<StaffMember[]> {
  return sql<StaffMember[]>`
    select m.user_id as "userId", coalesce(m.display_name, u.name, 'Staff') as name, u.phone,
           m.role, coalesce(m.job_title, case m.role when 'RECEPTION' then 'Receptionist' else 'Stylist' end) as "jobTitle",
           u.email, m.serves_customers as "servesCustomers", (u.password_hash is not null) as "hasPassword",
           m.invited_at as "invitedAt",
           m.commission_pct::float8 as "commissionPct",
           m.pay_type as "payType", m.monthly_salary as "monthlySalary", m.staff_code as "staffCode",
           (m.pin_hash is not null) as "hasPin", m.active, m.removed_at as "removedAt",
           m.plan_paused as "planPaused", m.plan_keep as "planKeep",
           u.last_login_at as "lastLoginAt", m.created_at as "addedAt"
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.role <> 'OWNER'
    order by (m.removed_at is null) desc, m.role, lower(coalesce(m.display_name, u.name))`;
}

/** e.g. "Raju Hair Studio" → RAJU-S03. Codes are unique across Sanwaro. */
async function nextStaffCode(salonId: string): Promise<string> {
  const [salon] = await sql<{ name: string }[]>`select name from salons where id = ${salonId}`;
  const word =
    (salon?.name ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .trim()
      .split(/\s+/)[0] ?? '';
  const prefix = word.length >= 2 ? word.slice(0, 6) : 'SW';
  const [row] = await sql<{ n: number | null }[]>`
    select max(substring(upper(staff_code) from ${`^${prefix}-S(\\d+)$`})::int) as n
    from salon_members where upper(staff_code) like ${`${prefix}-S%`}`;
  const n = (row?.n ?? 0) + 1;
  return `${prefix}-S${String(n).padStart(2, '0')}`;
}

/** Gives a member a staff code (if missing) and a fresh 6-digit PIN. */
async function issueBackupLogin(salonId: string, userId: string): Promise<BackupLogin> {
  const pin = randomDigits(6);
  const pinHash = await hashPassword(pin);
  for (let attempt = 0; attempt < 5; attempt++) {
    const [existing] = await sql<{ staff_code: string | null }[]>`
      select staff_code from salon_members where salon_id = ${salonId} and user_id = ${userId}`;
    const staffCode = existing?.staff_code ?? (await nextStaffCode(salonId));
    try {
      await sql`
        update salon_members set staff_code = ${staffCode}, pin_hash = ${pinHash}, updated_at = now()
        where salon_id = ${salonId} and user_id = ${userId}`;
      return { staffCode, pin };
    } catch (e) {
      // Another salon took the same code at the same moment: try the next number.
      if ((e as { constraint_name?: string }).constraint_name !== 'salon_members_staff_code_unique')
        throw e;
    }
  }
  throw new Error('Could not create a staff ID');
}

export async function addStaff(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<
  StaffResult<{ backup: BackupLogin; name: string; phone: string; invite: InviteResult }>
> {
  const parsed = staffInput.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: toFieldErrors(parsed.error) };
  const d = parsed.data;
  const phone = normalizeIndianPhone(d.phone);
  if (!phone) return { ok: false, fieldErrors: { phone: 'Enter a valid 10-digit mobile number' } };

  // A staff member's account is their phone. If they already use Sanwaro as a customer, reuse it.
  const [user] = await sql<{ id: string; status: string }[]>`
    insert into users (phone, name) values (${phone}, ${d.name})
    on conflict (phone) do update set name = coalesce(users.name, excluded.name)
    returning id, status`;
  if (user.status !== 'ACTIVE')
    return {
      ok: false,
      fieldErrors: { phone: 'This number’s account is suspended. Contact Sanwaro.' },
    };

  const [existing] = await sql<{ role: string; removed_at: Date | null }[]>`
    select role, removed_at from salon_members where salon_id = ${salonId} and user_id = ${user.id}`;
  if (existing?.role === 'OWNER')
    return { ok: false, fieldErrors: { phone: 'That’s the owner’s number.' } };
  if (existing && !existing.removed_at)
    return { ok: false, fieldErrors: { phone: 'This person is already on your team.' } };
  const rule = await teamRuleProblem(salonId, d.role, null);
  if (rule) return { ok: false, error: rule._, fieldErrors: rule._ ? undefined : rule };

  if (existing) {
    // Re-hiring someone keeps their old history and staff ID.
    await sql`
      update salon_members set role = ${d.role}, display_name = ${d.name}, commission_pct = ${d.commissionPct},
        pay_type = ${d.payType}, monthly_salary = ${d.monthlySalary}::int, job_title = ${d.jobTitle},
        serves_customers = ${d.servesCustomers},
        active = true, plan_paused = false, removed_at = null, updated_at = now()
      where salon_id = ${salonId} and user_id = ${user.id}`;
  } else {
    await sql`
      insert into salon_members (salon_id, user_id, role, display_name, commission_pct, pay_type,
                                 monthly_salary, serves_customers, job_title)
      values (${salonId}, ${user.id}, ${d.role}, ${d.name}, ${d.commissionPct}, ${d.payType},
              ${d.monthlySalary}::int, ${d.servesCustomers}, ${d.jobTitle})`;
  }
  await recordSalary(salonId, user.id, d.monthlySalary, actorId);
  const backup = await issueBackupLogin(salonId, user.id);

  await audit({
    actorId,
    action: existing ? 'staff.rehired' : 'staff.added',
    targetType: 'user',
    targetId: user.id,
    salonId,
    meta: {
      role: d.role,
      payType: d.payType,
      commissionPct: d.commissionPct,
      monthlySalary: d.monthlySalary,
    },
  });
  const [salon] = await sql<{ name: string }[]>`select name from salons where id = ${salonId}`;
  await trySms(
    phone,
    `${salon.name} added you on Sanwaro as ${d.jobTitle}. Sign in with this mobile number at ${appUrl('/login')}`
  );
  const invite = await inviteStaff(salonId, actorId, user.id, d.email || undefined);
  return { ok: true, backup, name: d.name, phone, invite };
}

export async function updateStaff(
  salonId: string,
  actorId: string,
  userId: string,
  input: unknown
): Promise<StaffResult> {
  const parsed = staffUpdate.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: toFieldErrors(parsed.error) };
  const d = parsed.data;
  const rule = await teamRuleProblem(salonId, d.role, '');
  if (rule) return { ok: false, fieldErrors: rule };
  const rows = await sql`
    update salon_members set display_name = ${d.name}, role = ${d.role}, commission_pct = ${d.commissionPct},
      pay_type = ${d.payType}, monthly_salary = ${d.monthlySalary}::int, job_title = ${d.jobTitle},
      serves_customers = ${d.servesCustomers}, updated_at = now()
    where salon_id = ${salonId} and user_id = ${userId} and role <> 'OWNER' and removed_at is null
    returning user_id`;
  if (!rows.length) return { ok: false, error: 'This staff member was not found.' };
  await recordSalary(salonId, userId, d.monthlySalary, actorId);
  await audit({
    actorId,
    action: 'staff.updated',
    targetType: 'user',
    targetId: userId,
    salonId,
    meta: d,
  });
  return { ok: true };
}

export async function resetPin(
  salonId: string,
  actorId: string,
  userId: string
): Promise<StaffResult<{ backup: BackupLogin }>> {
  const [m] = await sql`
    select 1 from salon_members where salon_id = ${salonId} and user_id = ${userId} and role <> 'OWNER' and removed_at is null`;
  if (!m) return { ok: false, error: 'This staff member was not found.' };
  const backup = await issueBackupLogin(salonId, userId);
  await audit({
    actorId,
    action: 'staff.pin_reset',
    targetType: 'user',
    targetId: userId,
    salonId,
  });
  return { ok: true, backup };
}

/** Access ends immediately (every page checks membership); bills and earnings history stay. */
export async function removeStaff(
  salonId: string,
  actorId: string,
  userId: string
): Promise<StaffResult> {
  const rows = await sql`
    update salon_members set active = false, plan_paused = false, removed_at = now(), pin_hash = null,
      updated_at = now()
    where salon_id = ${salonId} and user_id = ${userId} and role <> 'OWNER' and removed_at is null
    returning user_id`;
  if (!rows.length) return { ok: false, error: 'This staff member was not found.' };
  // An emailed login they never used stops working.
  await sql`update auth_tokens set used_at = now()
            where user_id = ${userId} and purpose = 'ACTIVATE' and used_at is null`;
  await audit({ actorId, action: 'staff.removed', targetType: 'user', targetId: userId, salonId });
  return { ok: true };
}

/**
 * The plan’s team rules: Basic has service staff only, up to 5; Pro any kind, up to 20.
 * `exceptUserId` is someone already counted (being rehired or edited).
 */
async function teamRuleProblem(
  salonId: string,
  role: StaffRole,
  exceptUserId: string | null
): Promise<Record<string, string> | null> {
  const e = await getEntitlements(salonId);
  if (!e.rules.staffAccess.includes(role))
    return {
      role: 'Front desk and manager accounts are part of Pro. On Basic, add service staff.',
    };
  if (exceptUserId === '') return null;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from salon_members
    where salon_id = ${salonId} and role <> 'OWNER' and removed_at is null and active
      and (${exceptUserId}::uuid is null or user_id <> ${exceptUserId}::uuid)`;
  if (n >= e.rules.maxStaff)
    return {
      _: e.pro
        ? `Your plan allows up to ${e.rules.maxStaff} team members. Remove someone first.`
        : `Basic allows up to ${e.rules.maxStaff} team members. Upgrade to Pro for up to 20.`,
    };
  return null;
}

export type InviteResult =
  | { status: 'SENT'; to: string; activation: boolean }
  | { status: 'NO_EMAIL' }
  | { status: 'BLOCKED'; message: string }
  | { status: 'FAILED'; to: string; message: string };

/**
 * Emails a team member their login for this salon: a one-time link to set a password, or a
 * sign-in link if they already have one. An owner may attach an email only to an account
 * that has never been used (no password, never signed in, no other salon); anyone else keeps
 * their own email, which they change themselves, so an owner can't take over an account.
 */
export async function inviteStaff(
  salonId: string,
  actorId: string,
  userId: string,
  rawEmail?: string,
  resent = false
): Promise<InviteResult> {
  const email = (rawEmail ?? '').trim().toLowerCase();
  if (email && !isEmail(email))
    return { status: 'BLOCKED', message: 'That email doesn’t look right.' };

  const [m] = await sql<
    {
      email: string | null;
      has_password: boolean;
      signed_in: boolean;
      other_salons: number;
      name: string;
      job_title: string | null;
      role: string;
      staff_code: string | null;
      salon: string;
      reply_to: string | null;
    }[]
  >`
    select u.email, u.password_hash is not null as has_password, u.last_login_at is not null as signed_in,
      (select count(*)::int from salon_members o where o.user_id = u.id and o.salon_id <> m.salon_id
         and o.removed_at is null) as other_salons,
      coalesce(m.display_name, u.name, 'there') as name, m.job_title, m.role, m.staff_code,
      s.name as salon,
      coalesce(s.email, (select ou.email from salon_members om join users ou on ou.id = om.user_id
                         where om.salon_id = s.id and om.role = 'OWNER' and om.removed_at is null
                         order by om.created_at limit 1)) as reply_to
    from salon_members m join users u on u.id = m.user_id join salons s on s.id = m.salon_id
    where m.salon_id = ${salonId} and m.user_id = ${userId} and m.role <> 'OWNER' and m.removed_at is null`;
  if (!m) return { status: 'BLOCKED', message: 'This team member was not found.' };

  let to = m.email;
  if (email && email !== (m.email ?? '')) {
    const fresh = !m.has_password && !m.signed_in && m.other_salons === 0;
    if (!fresh)
      return {
        status: 'BLOCKED',
        message: m.email
          ? `They already have their own Sanwaro login (${m.email}). They can change their email themselves in Profile.`
          : 'They already use Sanwaro with this mobile number. They can add their email themselves in Profile.',
      };
    const [clash] =
      await sql`select 1 from users where lower(email) = ${email} and id <> ${userId}`;
    if (clash)
      return { status: 'BLOCKED', message: `${email} already belongs to another Sanwaro account.` };
    await sql`update users set email = ${email}, email_verified_at = null, updated_at = now() where id = ${userId}`;
    to = email;
  }
  if (!to) return { status: 'NO_EMAIL' };

  let token: string | null = null;
  if (!m.has_password) {
    token = randomToken();
    await sql.begin(async (tx) => {
      await tx`update auth_tokens set used_at = now()
               where user_id = ${userId} and purpose = 'ACTIVATE' and used_at is null`;
      await tx`insert into auth_tokens (user_id, purpose, token_hash, expires_at)
               values (${userId}, 'ACTIVATE', ${hashToken(token!)},
                       now() + make_interval(hours => ${ACTIVATION_HOURS}::int))`;
    });
  }
  const res = await mailStaffInvite({
    salonId,
    salonName: m.salon,
    replyTo: m.reply_to,
    userId,
    email: to,
    name: m.name,
    jobTitle: m.job_title ?? (m.role === 'RECEPTION' ? 'Receptionist' : 'Stylist'),
    staffCode: m.staff_code,
    token,
    resent,
    by: actorId,
  });
  await sql`update salon_members set invited_at = now() where salon_id = ${salonId} and user_id = ${userId}`;
  await audit({
    actorId,
    action: resent ? 'staff.invite_resent' : 'staff.invited',
    targetType: 'user',
    targetId: userId,
    salonId,
    meta: { email: to, activation: !!token, sent: res.ok },
  });
  return res.ok
    ? { status: 'SENT', to, activation: !!token }
    : { status: 'FAILED', to, message: res.error };
}

/** The salary applies from the current month on; earlier months keep what was set then. */
async function recordSalary(salonId: string, userId: string, salary: number, actorId: string) {
  await sql`
    insert into staff_salary_history (salon_id, staff_id, effective_month, monthly_salary, created_by)
    values (${salonId}, ${userId}, date_trunc('month', now() at time zone 'Asia/Kolkata')::date,
            ${salary}::int, ${actorId})
    on conflict (salon_id, staff_id, effective_month)
    do update set monthly_salary = excluded.monthly_salary, created_by = excluded.created_by, created_at = now()`;
}

function toFieldErrors(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join('.') || '_'] ??= i.message;
  return out;
}

/** Whether the team (not just the owner) may change prices and give discounts at billing. */
export async function setTeamCanDiscount(salonId: string, actorId: string, on: boolean) {
  await sql`update salons set team_can_discount = ${on}, updated_at = now() where id = ${salonId}`;
  await audit({
    actorId,
    action: 'salon.team_discounts',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { on },
  });
  return { ok: true as const };
}

/**
 * On Basic: the owner picks which service staff keep working (up to Basic’s limit). Everyone
 * else is paused until the salon is on Pro again; nobody is removed.
 */
export async function chooseBasicTeam(
  salonId: string,
  actorId: string,
  keep: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = await getEntitlements(salonId);
  if (e.pro) return { ok: false, error: 'On Pro everyone can work. Nothing to choose.' };
  if (
    !Array.isArray(keep) ||
    keep.some((x) => typeof x !== 'string' || !/^[0-9a-f-]{36}$/i.test(x))
  )
    return { ok: false, error: 'Choose who stays.' };
  const ids = [...new Set(keep as string[])];
  if (ids.length > e.rules.maxStaff)
    return { ok: false, error: `Basic allows up to ${e.rules.maxStaff} service staff.` };
  const ok = await sql<{ userId: string }[]>`
    select user_id as "userId" from salon_members
    where salon_id = ${salonId} and role = 'STAFF' and removed_at is null and (active or plan_paused)
      and user_id = any(${ids}::uuid[])`;
  if (ok.length !== ids.length)
    return { ok: false, error: 'Only service staff on your team can be chosen.' };
  await sql.begin(async (tx) => {
    await tx`update salon_members set plan_keep = (user_id = any(${ids}::uuid[]))
             where salon_id = ${salonId} and role <> 'OWNER'`;
    await syncTeam(tx, salonId, e.access);
  });
  await audit({ actorId, action: 'staff.basic_team_chosen', salonId, meta: { keep: ids } });
  return { ok: true };
}
