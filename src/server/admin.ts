import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { clientInfo } from './request';
import { sendEmail, sendSms } from './notify';
import { destroyAllSessions, type PlatformRole, type SessionUser } from './auth/session';

/**
 * Super admin tools: look up any salon or account, suspend and reactivate them,
 * give or take executive access, reset two-step sign-in, and "view as" a salon.
 * Every change is written to the audit log with the reason.
 */

export type Result = { ok: true } | { ok: false; error: string };
export type SalonStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED';

const ID = /^[0-9a-f-]{36}$/i;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const digits = (q: string) => q.replace(/\D/g, '');

export const reasonInput = z
  .string()
  .trim()
  .min(5, 'Write a short reason (at least 5 characters).')
  .max(500, 'Keep the reason under 500 characters.');

// ---------------------------------------------------------------- salons

export interface AdminSalonRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: SalonStatus;
  ownerName: string | null;
  ownerPhone: string | null;
  team: number;
  bills30: number;
  revenue30: number;
  createdAt: Date;
  suspendedAt: Date | null;
}

export async function listSalons(opts: { q?: string; status?: 'live' | 'suspended' | 'all' }) {
  const q = (opts.q ?? '').trim();
  const d = digits(q);
  const status = opts.status ?? 'live';
  const [counts] = await sql<{ live: number; suspended: number; all: number }[]>`
    select count(*) filter (where status = 'ACTIVE')::int as live,
           count(*) filter (where status = 'SUSPENDED')::int as suspended,
           count(*)::int as all
    from salons`;
  const rows = await sql<AdminSalonRow[]>`
    select s.id, s.name, s.slug, s.city, s.status, s.created_at as "createdAt",
           s.suspended_at as "suspendedAt",
           o.name as "ownerName", o.phone as "ownerPhone",
           (select count(*)::int from salon_members m
             where m.salon_id = s.id and m.active and m.removed_at is null and m.role <> 'OWNER') as team,
           coalesce(b.n, 0)::int as bills30, coalesce(b.revenue, 0)::int as revenue30
    from salons s
    left join lateral (
      select u.name, u.phone from salon_members m join users u on u.id = m.user_id
      where m.salon_id = s.id and m.role = 'OWNER' and m.removed_at is null
      order by m.created_at limit 1
    ) o on true
    left join lateral (
      select count(*) as n, sum(total) as revenue from bills
      where salon_id = s.id and voided_at is null and created_at > now() - interval '30 days'
    ) b on true
    where ${
      status === 'live'
        ? sql`s.status = 'ACTIVE'`
        : status === 'suspended'
          ? sql`s.status = 'SUSPENDED'`
          : sql`true`
    }
    and ${
      q
        ? sql`(s.name ilike ${like(q)} or s.city ilike ${like(q)} or s.slug ilike ${like(q)}
               or o.name ilike ${like(q)} ${d.length >= 4 ? sql`or o.phone like ${like(d)}` : sql``})`
        : sql`true`
    }
    order by s.created_at desc
    limit 300`;
  return { rows, counts };
}

export interface AdminSalon {
  id: string;
  name: string;
  slug: string;
  status: SalonStatus;
  category: string;
  genderType: string;
  phone: string | null;
  upiId: string | null;
  address: string;
  city: string;
  pincode: string | null;
  createdAt: Date;
  suspendedAt: Date | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
  applicationId: string | null;
  applicationRef: string | null;
  stats: {
    bills30: number;
    revenue30: number;
    visits30: number;
    customers: number;
    services: number;
  };
  members: {
    userId: string;
    name: string | null;
    phone: string;
    role: 'OWNER' | 'RECEPTION' | 'STAFF';
    staffCode: string | null;
    active: boolean;
    userStatus: 'ACTIVE' | 'SUSPENDED';
    lastLoginAt: Date | null;
  }[];
}

export async function getSalonAdmin(id: string): Promise<AdminSalon | null> {
  if (!ID.test(id)) return null;
  const [s] = await sql<Omit<AdminSalon, 'stats' | 'members'>[]>`
    select s.id, s.name, s.slug, s.status, s.category, s.gender_type as "genderType", s.phone,
           s.upi_id as "upiId", s.address, s.city, s.pincode, s.created_at as "createdAt",
           s.suspended_at as "suspendedAt", s.suspended_reason as "suspendedReason",
           coalesce(sb.name, sb.email) as "suspendedBy",
           a.id as "applicationId", a.ref_code as "applicationRef"
    from salons s
    left join users sb on sb.id = s.suspended_by
    left join salon_applications a on a.salon_id = s.id
    where s.id = ${id}`;
  if (!s) return null;
  const [[stats], members] = await Promise.all([
    sql<AdminSalon['stats'][]>`
      select
        (select count(*)::int from bills where salon_id = ${id} and voided_at is null and created_at > now() - interval '30 days') as bills30,
        (select coalesce(sum(total), 0)::int from bills where salon_id = ${id} and voided_at is null and created_at > now() - interval '30 days') as revenue30,
        (select count(*)::int from appointments where salon_id = ${id} and created_at > now() - interval '30 days') as visits30,
        (select count(*)::int from customers where salon_id = ${id}) as customers,
        (select count(*)::int from services where salon_id = ${id} and active) as services`,
    sql<AdminSalon['members']>`
      select u.id as "userId", coalesce(m.display_name, u.name) as name, u.phone, m.role,
             m.staff_code as "staffCode", (m.active and m.removed_at is null) as active,
             u.status as "userStatus", u.last_login_at as "lastLoginAt"
      from salon_members m join users u on u.id = m.user_id
      where m.salon_id = ${id}
      order by (m.role = 'OWNER') desc, (m.active and m.removed_at is null) desc, m.created_at`,
  ]);
  return { ...s, stats, members };
}

async function salonOwnerContacts(salonId: string) {
  return sql<{ name: string | null; phone: string; email: string | null }[]>`
    select u.name, u.phone, u.email from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.role = 'OWNER' and m.removed_at is null`;
}

export async function setSalonSuspended(
  actor: SessionUser,
  salonId: string,
  suspend: boolean,
  rawReason: string
): Promise<Result> {
  if (actor.platformRole !== 'SUPER_ADMIN')
    return { ok: false, error: 'Only a super admin can do this.' };
  if (!ID.test(salonId)) return { ok: false, error: 'Salon not found.' };
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return { ok: false, error: reason.error.issues[0].message };

  const [row] = suspend
    ? await sql<{ name: string }[]>`
        update salons set status = 'SUSPENDED', suspended_at = now(), suspended_reason = ${reason.data},
          suspended_by = ${actor.id}, updated_at = now()
        where id = ${salonId} and status = 'ACTIVE' returning name`
    : await sql<{ name: string }[]>`
        update salons set status = 'ACTIVE', suspended_at = null, suspended_reason = null,
          suspended_by = null, updated_at = now()
        where id = ${salonId} and status = 'SUSPENDED' returning name`;
  if (!row)
    return {
      ok: false,
      error: suspend
        ? 'This salon is not live, so it can’t be suspended.'
        : 'This salon is not suspended.',
    };

  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: suspend ? 'salon.suspended' : 'salon.reactivated',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { reason: reason.data },
    ip,
  });

  for (const o of await salonOwnerContacts(salonId)) {
    const text = suspend
      ? `${row.name} has been paused on Sanwaro. Your team can't use the dashboard and customers can't find the salon until it is reactivated.\n\nReason: ${reason.data}\n\nReply to this message or call Sanwaro support to sort it out.`
      : `${row.name} is live on Sanwaro again. Your team can sign in and take walk-ins as usual.`;
    try {
      await sendSms(o.phone, text.split('\n\n').slice(0, 2).join(' '));
      if (o.email)
        await sendEmail({
          to: o.email,
          subject: suspend ? `${row.name} is paused on Sanwaro` : `${row.name} is live again`,
          text: `Hi ${o.name ?? 'there'},\n\n${text}\n\n— Sanwaro`,
        });
    } catch (e) {
      console.error('suspension notice failed', e);
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------- users

export type UserKind = 'all' | 'customers' | 'team' | 'admins' | 'suspended';

export interface AdminUserRow {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  platformRole: PlatformRole;
  status: 'ACTIVE' | 'SUSPENDED';
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: { salonId: string; salonName: string; role: 'OWNER' | 'RECEPTION' | 'STAFF' }[];
}

export async function listUsers(opts: { q?: string; kind?: UserKind }) {
  const q = (opts.q ?? '').trim();
  const d = digits(q);
  const kind = opts.kind ?? 'all';
  const isMember = sql`exists (select 1 from salon_members m where m.user_id = u.id and m.removed_at is null)`;
  const [counts] = await sql<Record<UserKind, number>[]>`
    select count(*)::int as all,
           count(*) filter (where platform_role = 'USER' and not ${isMember})::int as customers,
           count(*) filter (where ${isMember})::int as team,
           count(*) filter (where platform_role <> 'USER')::int as admins,
           count(*) filter (where status = 'SUSPENDED')::int as suspended
    from users u`;
  const rows = await sql<AdminUserRow[]>`
    select u.id, u.name, u.phone, u.email, u.platform_role as "platformRole", u.status,
           u.last_login_at as "lastLoginAt", u.created_at as "createdAt",
           coalesce((
             select json_agg(json_build_object('salonId', s.id, 'salonName', s.name, 'role', m.role)
                             order by (m.role = 'OWNER') desc, s.name)
             from salon_members m join salons s on s.id = m.salon_id
             where m.user_id = u.id and m.active and m.removed_at is null
           ), '[]'::json) as roles
    from users u
    where ${
      kind === 'customers'
        ? sql`u.platform_role = 'USER' and not ${isMember}`
        : kind === 'team'
          ? isMember
          : kind === 'admins'
            ? sql`u.platform_role <> 'USER'`
            : kind === 'suspended'
              ? sql`u.status = 'SUSPENDED'`
              : sql`true`
    }
    and ${
      q
        ? sql`(u.name ilike ${like(q)} or u.email ilike ${like(q)}
               ${d.length >= 4 ? sql`or u.phone like ${like(d)}` : sql``})`
        : sql`true`
    }
    order by coalesce(u.last_login_at, u.created_at) desc
    limit 300`;
  return { rows, counts };
}

export interface AdminUser extends AdminUserRow {
  suspendedAt: Date | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
  totpEnabled: boolean;
  sessions: number;
  bookings: number;
  pastRoles: { salonId: string; salonName: string; role: string }[];
}

export async function getUserAdmin(id: string): Promise<AdminUser | null> {
  if (!ID.test(id)) return null;
  const [u] = await sql<AdminUser[]>`
    select u.id, u.name, u.phone, u.email, u.platform_role as "platformRole", u.status,
           u.last_login_at as "lastLoginAt", u.created_at as "createdAt",
           u.suspended_at as "suspendedAt", u.suspended_reason as "suspendedReason",
           coalesce(sb.name, sb.email) as "suspendedBy",
           (u.totp_enabled_at is not null) as "totpEnabled",
           (select count(*)::int from sessions s where s.user_id = u.id and s.expires_at > now()) as sessions,
           (select count(*)::int from appointments a join customers c on c.id = a.customer_id
             where c.user_id = u.id) as bookings,
           coalesce((
             select json_agg(json_build_object('salonId', s.id, 'salonName', s.name, 'role', m.role) order by s.name)
             from salon_members m join salons s on s.id = m.salon_id
             where m.user_id = u.id and m.active and m.removed_at is null
           ), '[]'::json) as roles,
           coalesce((
             select json_agg(json_build_object('salonId', s.id, 'salonName', s.name, 'role', m.role) order by s.name)
             from salon_members m join salons s on s.id = m.salon_id
             where m.user_id = u.id and not (m.active and m.removed_at is null)
           ), '[]'::json) as "pastRoles"
    from users u left join users sb on sb.id = u.suspended_by
    where u.id = ${id}`;
  return u ?? null;
}

async function targetUser(actor: SessionUser, userId: string) {
  if (actor.platformRole !== 'SUPER_ADMIN') return { error: 'Only a super admin can do this.' };
  if (!ID.test(userId)) return { error: 'Account not found.' };
  const [u] = await sql<
    { id: string; platformRole: PlatformRole; status: string; name: string | null }[]
  >`
    select id, platform_role as "platformRole", status, name from users where id = ${userId}`;
  if (!u) return { error: 'Account not found.' };
  return { user: u };
}

export async function setUserSuspended(
  actor: SessionUser,
  userId: string,
  suspend: boolean,
  rawReason: string
): Promise<Result> {
  const t = await targetUser(actor, userId);
  if ('error' in t) return { ok: false, error: t.error! };
  if (userId === actor.id) return { ok: false, error: 'You can’t suspend your own account.' };
  if (t.user.platformRole === 'SUPER_ADMIN')
    return { ok: false, error: 'Super admin accounts can’t be suspended here.' };
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return { ok: false, error: reason.error.issues[0].message };

  const [row] = suspend
    ? await sql`
        update users set status = 'SUSPENDED', suspended_at = now(), suspended_reason = ${reason.data},
          suspended_by = ${actor.id}, updated_at = now()
        where id = ${userId} and status = 'ACTIVE' returning id`
    : await sql`
        update users set status = 'ACTIVE', suspended_at = null, suspended_reason = null,
          suspended_by = null, updated_at = now()
        where id = ${userId} and status = 'SUSPENDED' returning id`;
  if (!row)
    return {
      ok: false,
      error: suspend ? 'This account is already suspended.' : 'This account is not suspended.',
    };
  if (suspend) await destroyAllSessions(userId);

  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: suspend ? 'user.suspended' : 'user.reactivated',
    targetType: 'user',
    targetId: userId,
    meta: { reason: reason.data },
    ip,
  });
  return { ok: true };
}

export async function setExecutive(
  actor: SessionUser,
  userId: string,
  on: boolean
): Promise<Result> {
  const t = await targetUser(actor, userId);
  if ('error' in t) return { ok: false, error: t.error! };
  if (t.user.platformRole === 'SUPER_ADMIN')
    return { ok: false, error: 'Super admin access is managed from the command line.' };
  if (on && t.user.status !== 'ACTIVE')
    return { ok: false, error: 'Reactivate this account first.' };
  const role: PlatformRole = on ? 'EXECUTIVE' : 'USER';
  if (t.user.platformRole === role) return { ok: true };
  await sql`update users set platform_role = ${role}, updated_at = now() where id = ${userId}`;
  // Admin pages are gated by role on every request; ending sessions makes the change obvious at once.
  if (!on) await destroyAllSessions(userId);
  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: on ? 'admin.executive_added' : 'admin.executive_removed',
    targetType: 'user',
    targetId: userId,
    ip,
  });
  return { ok: true };
}

export async function resetTwoStep(actor: SessionUser, userId: string): Promise<Result> {
  const t = await targetUser(actor, userId);
  if ('error' in t) return { ok: false, error: t.error! };
  if (userId === actor.id)
    return { ok: false, error: 'Use Security in the menu to change your own two-step sign-in.' };
  if (t.user.platformRole === 'SUPER_ADMIN')
    return {
      ok: false,
      error: 'Reset another super admin from the command line (admin:create --reset-2fa).',
    };
  await sql.begin(async (tx) => {
    await tx`update users set totp_secret = null, totp_pending_secret = null, totp_enabled_at = null,
               totp_last_step = null where id = ${userId}`;
    await tx`delete from recovery_codes where user_id = ${userId}`;
  });
  await destroyAllSessions(userId);
  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: 'auth.2fa_reset',
    targetType: 'user',
    targetId: userId,
    ip,
  });
  return { ok: true };
}

export async function signOutEverywhere(actor: SessionUser, userId: string): Promise<Result> {
  const t = await targetUser(actor, userId);
  if ('error' in t) return { ok: false, error: t.error! };
  if (userId === actor.id) return { ok: false, error: 'Use Sign out to end your own session.' };
  await destroyAllSessions(userId);
  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: 'user.signed_out',
    targetType: 'user',
    targetId: userId,
    ip,
  });
  return { ok: true };
}

// ---------------------------------------------------------------- view as

export const VIEW_AS_MINUTES = 60;

export async function startViewAs(actor: SessionUser, salonId: string): Promise<Result> {
  if (actor.platformRole !== 'SUPER_ADMIN')
    return { ok: false, error: 'Only a super admin can do this.' };
  if (!ID.test(salonId)) return { ok: false, error: 'Salon not found.' };
  const [s] = await sql`select id from salons where id = ${salonId}`;
  if (!s) return { ok: false, error: 'Salon not found.' };
  await sql`
    update sessions set view_as_salon_id = ${salonId},
      view_as_until = now() + make_interval(mins => ${VIEW_AS_MINUTES}::int)
    where id = ${actor.sessionId}`;
  const { ip } = await clientInfo();
  await audit({
    actorId: actor.id,
    action: 'admin.view_as_started',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    ip,
  });
  return { ok: true };
}

export async function stopViewAs(actor: SessionUser): Promise<string | null> {
  const [row] = await sql<{ salon_id: string | null }[]>`
    update sessions s set view_as_salon_id = null, view_as_until = null
    from (select view_as_salon_id from sessions where id = ${actor.sessionId}) old
    where s.id = ${actor.sessionId}
    returning old.view_as_salon_id as salon_id`;
  if (row?.salon_id) {
    const { ip } = await clientInfo();
    await audit({
      actorId: actor.id,
      action: 'admin.view_as_ended',
      targetType: 'salon',
      targetId: row.salon_id,
      salonId: row.salon_id,
      ip,
    });
  }
  return row?.salon_id ?? null;
}

// ---------------------------------------------------------------- activity

export async function recentActivity(where: { salonId?: string; userId?: string }, limit = 15) {
  return sql<
    {
      id: number;
      action: string;
      createdAt: Date;
      actor: string | null;
      meta: Record<string, unknown>;
    }[]
  >`
    select l.id, l.action, l.created_at as "createdAt", l.meta,
           coalesce(u.name, u.email, u.phone) as actor
    from audit_log l left join users u on u.id = l.actor_id
    where ${
      where.salonId
        ? sql`l.salon_id = ${where.salonId}`
        : sql`(l.actor_id = ${where.userId!} or (l.target_type = 'user' and l.target_id = ${where.userId!}))`
    }
    order by l.created_at desc limit ${limit}`;
}
