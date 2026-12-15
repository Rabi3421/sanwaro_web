import 'server-only';
import { sql } from './db';
import { hashToken, randomToken } from './crypto';
import { appUrl, sendEmail, sendSms } from './notify';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { getApplication } from './applications';
import { ensureCategory } from './menu';

const ACTIVATION_HOURS = 48;

export type ReviewResult = { ok: true } | { ok: false; error: string };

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
  const [row] = await sql<{ ref_code: string; phone: string; owner_email: string | null }[]>`
    update salon_applications a set status = 'CHANGES_NEEDED', review_note = ${note.trim()},
      reviewer_id = ${reviewer.id}, reviewed_at = now(), updated_at = now()
    from users u
    where a.id = ${id} and u.id = a.applicant_user_id and a.status in ('SUBMITTED', 'IN_REVIEW')
    returning a.ref_code, u.phone, a.owner_email`;
  if (!row) return { ok: false, error: 'This application is no longer waiting for review.' };

  await audit({
    actorId: reviewer.id,
    action: 'application.changes_requested',
    targetType: 'application',
    targetId: id,
    meta: { note },
  });
  const link = appUrl('/partner/register');
  await sendSms(
    row.phone,
    `Sanwaro: please update your application ${row.ref_code}: ${note.trim().slice(0, 80)}. ${link}`
  );
  if (row.owner_email) {
    await sendEmail({
      to: row.owner_email,
      subject: `Action needed on your Sanwaro application ${row.ref_code}`,
      text: `Our team reviewed your salon application and needs a small change:\n\n"${note.trim()}"\n\nSign in with your mobile number to update it: ${link}\n\n— Team Sanwaro`,
    });
  }
  return { ok: true };
}

export async function rejectApplication(
  id: string,
  reviewer: SessionUser,
  note: string
): Promise<ReviewResult> {
  if (note.trim().length < 5) return { ok: false, error: 'Give the owner a reason.' };
  const [row] = await sql<{ ref_code: string; phone: string; owner_email: string | null }[]>`
    update salon_applications a set status = 'REJECTED', review_note = ${note.trim()},
      reviewer_id = ${reviewer.id}, reviewed_at = now(), updated_at = now()
    from users u
    where a.id = ${id} and u.id = a.applicant_user_id and a.status in ('SUBMITTED', 'IN_REVIEW')
    returning a.ref_code, u.phone, a.owner_email`;
  if (!row) return { ok: false, error: 'This application is no longer waiting for review.' };

  await audit({
    actorId: reviewer.id,
    action: 'application.rejected',
    targetType: 'application',
    targetId: id,
    meta: { note },
  });
  await sendSms(
    row.phone,
    `Sanwaro: we could not approve your application ${row.ref_code}. Details: ${appUrl('/partner/register')}`
  );
  if (row.owner_email) {
    await sendEmail({
      to: row.owner_email,
      subject: `Your Sanwaro application ${row.ref_code}`,
      text: `We’re sorry, we couldn’t approve your salon application.\n\nReason: "${note.trim()}"\n\nIf things change, you can apply again at ${appUrl('/partner/register')}\n\n— Team Sanwaro`,
    });
  }
  return { ok: true };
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

  const link = outcome.activationToken
    ? appUrl(`/activate/${outcome.activationToken}`)
    : appUrl('/login');
  await sendEmail({
    to: outcome.email,
    subject: `${app.salonName} is approved on Sanwaro`,
    text: outcome.activationToken
      ? `Hi ${app.ownerName},\n\nGood news: ${app.salonName} is verified and live on Sanwaro.\n\nYour admin login ID: ${outcome.email}\n\nSet your password and open your dashboard (link works once, for ${ACTIVATION_HOURS} hours):\n${link}\n\nYou can also always sign in with your mobile number and a one-time code.\n\n— Team Sanwaro`
      : `Hi ${app.ownerName},\n\nGood news: ${app.salonName} is verified and live on Sanwaro. Sign in to your dashboard: ${link}\n\n— Team Sanwaro`,
  });
  await sendSms(
    app.phone,
    `Sanwaro: ${app.salonName} is approved! We emailed your login to ${outcome.email}.`
  );
  return { ok: true };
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
