import 'server-only';
import { sql } from './db';
import { hashToken, randomToken } from './crypto';
import { appUrl, trySms } from './notify';
import { ACTIVATION_HOURS, mailApproved, mailChangesNeeded, mailRejected } from './onboarding-mail';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { getApplication } from './applications';
import { ensureCategory } from './menu';
import { startTrial } from './subscription';

export type ReviewResult = { ok: true; warning?: string } | { ok: false; error: string };

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

/** An executive opening a submitted application claims it ("In review"). */
export async function claimApplication(id: string, reviewer: SessionUser) {
  const rows = await sql`
    update salon_applications set status = 'IN_REVIEW', reviewer_id = ${reviewer.id}, updated_at = now()
    where id = ${id} and status = 'SUBMITTED' returning id`;
  if (rows.length)
    await audit({
      actorId: reviewer.id,
      action: 'application.claimed',
      targetType: 'application',
      targetId: id,
    });
}

export async function requestChanges(
  id: string,
  reviewer: SessionUser,
  note: string
): Promise<ReviewResult> {
  if (note.trim().length < 5) return { ok: false, error: 'Tell the owner what to change.' };
  const [row] = await sql<
    {
      ref_code: string;
      phone: string;
      owner_email: string | null;
      owner_name: string | null;
      salon_name: string | null;
      user_id: string;
    }[]
  >`
    update salon_applications a set status = 'CHANGES_NEEDED', review_note = ${note.trim()},
      reviewer_id = ${reviewer.id}, reviewed_at = now(), updated_at = now()
    from users u
    where a.id = ${id} and u.id = a.applicant_user_id and a.status in ('SUBMITTED', 'IN_REVIEW')
    returning a.ref_code, u.phone, a.owner_email, a.owner_name, a.salon_name, u.id as user_id`;
  if (!row) return { ok: false, error: 'This application is no longer waiting for review.' };

  await audit({
    actorId: reviewer.id,
    action: 'application.changes_requested',
    targetType: 'application',
    targetId: id,
    meta: { note },
  });
  await trySms(
    row.phone,
    `Sanwaro: please update your application ${row.ref_code}: ${note.trim().slice(0, 80)}. ${appUrl('/partner/register')}`
  );
  const mail = row.owner_email
    ? await mailChangesNeeded(
        {
          id,
          refCode: row.ref_code,
          ownerName: row.owner_name,
          salonName: row.salon_name,
          email: row.owner_email,
          userId: row.user_id,
        },
        note.trim(),
        reviewer.id
      )
    : null;
  return mail && !mail.ok
    ? { ok: true, warning: `Saved, but the email didn’t go out: ${mail.error}` }
    : { ok: true };
}

export async function rejectApplication(
  id: string,
  reviewer: SessionUser,
  note: string
): Promise<ReviewResult> {
  if (note.trim().length < 5) return { ok: false, error: 'Give the owner a reason.' };
  const [row] = await sql<
    {
      ref_code: string;
      phone: string;
      owner_email: string | null;
      owner_name: string | null;
      salon_name: string | null;
      user_id: string;
    }[]
  >`
    update salon_applications a set status = 'REJECTED', review_note = ${note.trim()},
      reviewer_id = ${reviewer.id}, reviewed_at = now(), updated_at = now()
    from users u
    where a.id = ${id} and u.id = a.applicant_user_id and a.status in ('SUBMITTED', 'IN_REVIEW')
    returning a.ref_code, u.phone, a.owner_email, a.owner_name, a.salon_name, u.id as user_id`;
  if (!row) return { ok: false, error: 'This application is no longer waiting for review.' };

  await audit({
    actorId: reviewer.id,
    action: 'application.rejected',
    targetType: 'application',
    targetId: id,
    meta: { note },
  });
  await trySms(
    row.phone,
    `Sanwaro: we could not approve your application ${row.ref_code}. Details: ${appUrl('/partner/register')}`
  );
  const mail = row.owner_email
    ? await mailRejected(
        {
          id,
          refCode: row.ref_code,
          ownerName: row.owner_name,
          salonName: row.salon_name,
          email: row.owner_email,
          userId: row.user_id,
        },
        note.trim(),
        reviewer.id
      )
    : null;
  return mail && !mail.ok
    ? { ok: true, warning: `Saved, but the email didn’t go out: ${mail.error}` }
    : { ok: true };
}

/**
 * Approval creates the live salon, its services and the owner's membership in one
 * transaction, then emails a one-time activation link (no password is ever emailed).
 */
export async function approveApplication(
  id: string,
  reviewer: SessionUser,
  note?: string
): Promise<ReviewResult> {
  const app = await getApplication(id);
  if (!app || !['SUBMITTED', 'IN_REVIEW'].includes(app.status)) {
    return { ok: false, error: 'This application is no longer waiting for review.' };
  }

  let outcome: {
    salonId: string;
    userId: string;
    email: string;
    hasPassword: boolean;
    activationToken: string | null;
  };
  try {
    outcome = await sql.begin(async (tx) => {
      const [locked] = await tx<{ applicant_user_id: string; status: string }[]>`
        select applicant_user_id, status from salon_applications where id = ${id} for update`;
      if (!['SUBMITTED', 'IN_REVIEW'].includes(locked.status))
        throw new ReviewError('This application was already decided.');
      const userId = locked.applicant_user_id;

      const [clash] =
        await tx`select 1 from users where lower(email) = ${app.ownerEmail!.toLowerCase()} and id <> ${userId}`;
      if (clash)
        throw new ReviewError(
          `${app.ownerEmail} is already used by another account. Ask the owner for a different email.`
        );

      // Unique, readable slug: raju-hair-studio-bhubaneswar, then -2, -3…
      const base = slugify(`${app.salonName}-${app.city}`) || 'salon';
      const taken = new Set(
        (
          await tx<
            { slug: string }[]
          >`select slug from salons where slug = ${base} or slug like ${base + '-%'}`
        ).map((r) => r.slug)
      );
      let slug = base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

      const front = app.photos.find((p) => p.kind === 'front') ?? app.photos[0];
      const [salon] = await tx<{ id: string }[]>`
        insert into salons (slug, name, phone, owner_id, status, category, gender_type, cover_image,
                            address, city, pincode, location, opens_at, closes_at, weekly_off, upi_id, photos)
        values (${slug}, ${app.salonName}, ${app.phone}, ${userId}, 'ACTIVE', ${app.category}, ${app.genderType},
                ${front ? `/api/uploads/${front.id}` : null}, ${app.address}, ${app.city}, ${app.pincode},
                ST_SetSRID(ST_MakePoint(${app.lng}::float8, ${app.lat}::float8), 4326)::geography,
                ${app.opensAt}::time, ${app.closesAt}::time, ${app.weeklyOff}::smallint[], ${app.upiId},
                ${tx.json(app.photos)})
        returning id`;

      for (const s of app.services) {
        const categoryId = await ensureCategory(tx, salon.id, s.category);
        await tx`insert into services (salon_id, name, category, category_id, price, duration_min)
                 values (${salon.id}, ${s.name}, ${s.category}, ${categoryId}, ${s.price}::int, ${s.durationMin}::int)`;
      }

      const [user] = await tx<{ password_hash: string | null }[]>`
        update users set name = ${app.ownerName}, email = ${app.ownerEmail}, updated_at = now()
        where id = ${userId} returning password_hash`;

      await tx`insert into salon_members (salon_id, user_id, role, display_name)
               values (${salon.id}, ${userId}, 'OWNER', ${app.ownerName})`;
      // The salon is live: its 30-day free trial of Pro starts now.
      await startTrial(tx, salon.id, reviewer.id);

      await tx`
        update salon_applications set status = 'APPROVED', salon_id = ${salon.id}, reviewer_id = ${reviewer.id},
          reviewed_at = now(), review_note = ${note?.trim() || null}, updated_at = now()
        where id = ${id}`;

      let activationToken: string | null = null;
      if (!user.password_hash) {
        activationToken = randomToken();
        await tx`
          insert into auth_tokens (user_id, purpose, token_hash, expires_at)
          values (${userId}, 'ACTIVATE', ${hashToken(activationToken)}, now() + make_interval(hours => ${ACTIVATION_HOURS}::int))`;
      }
      return {
        salonId: salon.id,
        userId,
        email: app.ownerEmail!,
        hasPassword: !!user.password_hash,
        activationToken,
      };
    });
  } catch (e) {
    if (e instanceof ReviewError) return { ok: false, error: e.message };
    throw e;
  }

  await audit({
    actorId: reviewer.id,
    action: 'application.approved',
    targetType: 'application',
    targetId: id,
    salonId: outcome.salonId,
    meta: { note: note ?? null },
  });

  const [salonRow] = await sql<
    { slug: string }[]
  >`select slug from salons where id = ${outcome.salonId}`;
  const mail = await mailApproved(
    {
      applicationId: id,
      userId: outcome.userId,
      email: outcome.email,
      ownerName: app.ownerName,
      salonName: app.salonName!,
      slug: salonRow?.slug ?? null,
      activationToken: outcome.activationToken,
    },
    reviewer.id
  );
  await trySms(
    app.phone,
    `Sanwaro: ${app.salonName} is approved! We emailed your login to ${outcome.email}.`
  );
  return mail.ok
    ? { ok: true }
    : {
        ok: true,
        warning: `The salon is approved, but the email to ${outcome.email} didn’t go out (${mail.error}). Use “Resend login email” once email is set up.`,
      };
}

/**
 * Sends the owner of an approved salon their login again: a fresh one-time link if they
 * never set a password (older links stop working), else a sign-in link. An admin may fix a
 * mistyped email at the same time.
 */
export async function resendOwnerLogin(
  id: string,
  reviewer: SessionUser,
  newEmail?: string
): Promise<ReviewResult> {
  const email = (newEmail ?? '').trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { ok: false, error: 'That email doesn’t look right.' };
  let out: {
    userId: string;
    email: string;
    ownerName: string | null;
    salonName: string;
    slug: string | null;
    token: string | null;
    changed: boolean;
  };
  try {
    out = await sql.begin(async (tx) => {
      const [a] = await tx<
        {
          user_id: string;
          email: string | null;
          name: string | null;
          password_hash: string | null;
          salon: string;
          slug: string | null;
          status: string;
        }[]
      >`select u.id as user_id, u.email, u.name, u.password_hash, a.status,
               coalesce(s.name, a.salon_name) as salon, s.slug
        from salon_applications a join users u on u.id = a.applicant_user_id
        left join salons s on s.id = a.salon_id
        where a.id = ${id} for update of a`;
      if (!a || a.status !== 'APPROVED')
        throw new ReviewError('Only an approved salon’s owner can be sent a login.');
      let to = a.email;
      let changed = false;
      if (email && email !== (a.email ?? '').toLowerCase()) {
        const [clash] =
          await tx`select 1 from users where lower(email) = ${email} and id <> ${a.user_id}`;
        if (clash) throw new ReviewError(`${email} already belongs to another account.`);
        await tx`update users set email = ${email}, email_verified_at = null, updated_at = now()
                 where id = ${a.user_id}`;
        await tx`update salon_applications set owner_email = ${email}, updated_at = now() where id = ${id}`;
        to = email;
        changed = true;
      }
      if (!to) throw new ReviewError('Add the owner’s email first.');
      let token: string | null = null;
      if (!a.password_hash) {
        await tx`update auth_tokens set used_at = now()
                 where user_id = ${a.user_id} and purpose = 'ACTIVATE' and used_at is null`;
        token = randomToken();
        await tx`
          insert into auth_tokens (user_id, purpose, token_hash, expires_at)
          values (${a.user_id}, 'ACTIVATE', ${hashToken(token)}, now() + make_interval(hours => ${ACTIVATION_HOURS}::int))`;
      }
      return {
        userId: a.user_id,
        email: to,
        ownerName: a.name,
        salonName: a.salon,
        slug: a.slug,
        token,
        changed,
      };
    });
  } catch (e) {
    if (e instanceof ReviewError) return { ok: false, error: e.message };
    throw e;
  }
  await audit({
    actorId: reviewer.id,
    action: 'application.login_resent',
    targetType: 'application',
    targetId: id,
    meta: { email: out.email, emailChanged: out.changed, activation: !!out.token },
  });
  const mail = await mailApproved(
    {
      applicationId: id,
      userId: out.userId,
      email: out.email,
      ownerName: out.ownerName,
      salonName: out.salonName,
      slug: out.slug,
      activationToken: out.token,
      resent: true,
    },
    reviewer.id
  );
  return mail.ok ? { ok: true } : { ok: false, error: `The email didn’t go out: ${mail.error}` };
}

class ReviewError extends Error {}

/** For the review screen: the owner's account and whether the email/phone are already in use. */
export async function reviewChecks(id: string) {
  const [row] = await sql<{ email_clash: boolean; other_salons: number }[]>`
    select
      exists(select 1 from users x where lower(x.email) = lower(a.owner_email) and x.id <> a.applicant_user_id) as email_clash,
      (select count(*)::int from salon_members m where m.user_id = a.applicant_user_id and m.active) as other_salons
    from salon_applications a where a.id = ${id}`;
  return row;
}
