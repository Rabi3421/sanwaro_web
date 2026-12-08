import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { hashPassword, randomDigits } from './crypto';
import { normalizeIndianPhone } from './phone';
import { appUrl, sendSms } from './notify';
import { audit } from './audit';

export type StaffRole = 'RECEPTION' | 'STAFF';
import type { PayType } from '@/lib/pay';

export interface StaffMember {
  userId: string;
  name: string;
  phone: string;
  role: StaffRole;
  commissionPct: number;
  payType: PayType;
  monthlySalary: number;
  staffCode: string | null;
  hasPin: boolean;
  active: boolean;
  removedAt: Date | null;
  lastLoginAt: Date | null;
  addedAt: Date;
}

const staffFields = z.object({
  name: z.string().trim().min(2, 'Enter their name').max(60),
  phone: z.string().trim().min(1, 'Enter their mobile number'),
  role: z.enum(['RECEPTION', 'STAFF'], { message: 'Pick a role' }),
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
  .pick({ name: true, role: true, payType: true, commissionPct: true, monthlySalary: true })
  .transform(checkPay);

export type StaffResult<T = object> =
  ({ ok: true } & T) | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Credentials shown to the owner exactly once, for the staff member's backup login. */
export interface BackupLogin {
  staffCode: string;
  pin: string;
}

export async function listStaff(salonId: string): Promise<StaffMember[]> {
  return sql<StaffMember[]>`
    select m.user_id as "userId", coalesce(m.display_name, u.name, 'Staff') as name, u.phone,
           m.role, m.commission_pct::float8 as "commissionPct",
           m.pay_type as "payType", m.monthly_salary as "monthlySalary", m.staff_code as "staffCode",
           (m.pin_hash is not null) as "hasPin", m.active, m.removed_at as "removedAt",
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
): Promise<StaffResult<{ backup: BackupLogin; name: string; phone: string }>> {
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

  if (existing) {
    // Re-hiring someone keeps their old history and staff ID.
    await sql`
      update salon_members set role = ${d.role}, display_name = ${d.name}, commission_pct = ${d.commissionPct},
        pay_type = ${d.payType}, monthly_salary = ${d.monthlySalary}::int,
        serves_customers = ${d.role === 'STAFF'},
        active = true, removed_at = null, updated_at = now()
      where salon_id = ${salonId} and user_id = ${user.id}`;
  } else {
    await sql`
      insert into salon_members (salon_id, user_id, role, display_name, commission_pct, pay_type,
                                 monthly_salary, serves_customers)
      values (${salonId}, ${user.id}, ${d.role}, ${d.name}, ${d.commissionPct}, ${d.payType},
              ${d.monthlySalary}::int, ${d.role === 'STAFF'})`;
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
  await sendSms(
    phone,
    `${salon.name} added you on Sanwaro. Sign in with this mobile number at ${appUrl('/login')}`
  );
  return { ok: true, backup, name: d.name, phone };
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
  const rows = await sql`
    update salon_members set display_name = ${d.name}, role = ${d.role}, commission_pct = ${d.commissionPct},
      pay_type = ${d.payType}, monthly_salary = ${d.monthlySalary}::int,
      serves_customers = ${d.role === 'STAFF'}, updated_at = now()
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
    update salon_members set active = false, removed_at = now(), pin_hash = null, updated_at = now()
    where salon_id = ${salonId} and user_id = ${userId} and role <> 'OWNER' and removed_at is null
    returning user_id`;
  if (!rows.length) return { ok: false, error: 'This staff member was not found.' };
  await audit({ actorId, action: 'staff.removed', targetType: 'user', targetId: userId, salonId });
  return { ok: true };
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
