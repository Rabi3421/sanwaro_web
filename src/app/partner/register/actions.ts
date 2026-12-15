'use server';

import { revalidatePath } from 'next/cache';
import type { z } from 'zod';
import { sql } from '@/server/db';
import { requireUser } from '@/server/auth/session';
import { createDraft, getLatestApplication, isEditable } from '@/server/applications';
import { audit } from '@/server/audit';
import { trySms } from '@/server/notify';
import { mailAdminsNewApplication, mailApplicationReceived } from '@/server/onboarding-mail';
import { clientInfo } from '@/server/request';
import { STEPS, type Application, type StepKey } from '@/lib/onboarding';

export type SaveResult =
  | { ok: true; application: Application }
  | { ok: false; error?: string; fieldErrors?: Record<string, string> };

function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}

async function editableApplication(userId: string) {
  const app = await getLatestApplication(userId);
  if (!app || !isEditable(app.status)) return null;
  return app;
}

/** Files referenced by the form must have been uploaded by this same person. */
async function ownsUploads(userId: string, ids: string[]) {
  if (ids.length === 0) return true;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from uploads where owner_user_id = ${userId} and id = any(${ids}::uuid[])`;
  return n === new Set(ids).size;
}

export async function startApplication(): Promise<SaveResult> {
  const user = await requireUser('/partner/register');
  const app = await createDraft(user.id);
  revalidatePath('/partner/register');
  return { ok: true, application: app };
}

export async function saveStep(step: StepKey, input: unknown): Promise<SaveResult> {
  const user = await requireUser('/partner/register');
  const app = await editableApplication(user.id);
  if (!app) return { ok: false, error: 'This application can’t be edited right now.' };

  const def = STEPS.find((s) => s.key === step);
  if (!def) return { ok: false, error: 'Unknown step' };
  const parsed = def.schema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data as unknown;

  switch (step) {
    case 'owner': {
      const d = v as unknown as z.infer<(typeof STEPS)[0]['schema']>;
      const [taken] =
        await sql`select 1 from users where lower(email) = ${d.ownerEmail} and id <> ${user.id}`;
      if (taken)
        return {
          ok: false,
          fieldErrors: { ownerEmail: 'This email is already used by another Sanwaro account.' },
        };
      await sql`update salon_applications set owner_name = ${d.ownerName}, owner_email = ${d.ownerEmail}, updated_at = now() where id = ${app.id}`;
      await sql`update users set name = coalesce(name, ${d.ownerName}), updated_at = now() where id = ${user.id}`;
      break;
    }
    case 'salon': {
      const d = v as unknown as z.infer<(typeof STEPS)[1]['schema']>;
      await sql`
        update salon_applications set
          salon_name = ${d.salonName}, category = ${d.category}, gender_type = ${d.genderType},
          address = ${d.address}, city = ${d.city}, pincode = ${d.pincode},
          lat = ${d.lat}::float8, lng = ${d.lng}::float8,
          opens_at = ${d.opensAt}::time, closes_at = ${d.closesAt}::time,
          weekly_off = ${d.weeklyOff}::smallint[], updated_at = now()
        where id = ${app.id}`;
      break;
    }
    case 'photos': {
      const d = v as unknown as z.infer<(typeof STEPS)[2]['schema']>;
      if (
        !(await ownsUploads(
          user.id,
          d.photos.map((p) => p.id)
        ))
      )
        return { ok: false, error: 'Please upload the photos again.' };
      await sql`update salon_applications set photos = ${sql.json(d.photos)}, updated_at = now() where id = ${app.id}`;
      break;
    }
    case 'services': {
      const d = v as unknown as z.infer<(typeof STEPS)[3]['schema']>;
      await sql`
        update salon_applications set services = ${sql.json(d.services)}, chairs = ${d.chairs}::int,
          staff_count = ${d.staffCount}::int, updated_at = now()
        where id = ${app.id}`;
      break;
    }
    case 'payments': {
      const d = v as unknown as z.infer<(typeof STEPS)[4]['schema']>;
      if (
        !(await ownsUploads(
          user.id,
          d.documents.map((p) => p.id)
        ))
      )
        return { ok: false, error: 'Please upload the documents again.' };
      await sql`
        update salon_applications set upi_id = ${d.upiId}, gstin = ${d.gstin || null},
          documents = ${sql.json(d.documents)}, updated_at = now()
        where id = ${app.id}`;
      break;
    }
  }
  return { ok: true, application: (await getLatestApplication(user.id))! };
}

export async function submitApplication(): Promise<SaveResult> {
  const user = await requireUser('/partner/register');
  const app = await editableApplication(user.id);
  if (!app) return { ok: false, error: 'This application can’t be submitted right now.' };

  // Re-check every step against what is stored.
  const stored = { ...app, gstin: app.gstin ?? '' };
  for (const step of STEPS) {
    const parsed = step.schema.safeParse(stored);
    if (!parsed.success) {
      return {
        ok: false,
        error: `Please complete the “${step.title}” step.`,
        fieldErrors: fieldErrors(parsed.error),
      };
    }
  }

  const resubmitted = app.status === 'CHANGES_NEEDED';
  await sql`
    update salon_applications set status = 'SUBMITTED', submitted_at = now(), updated_at = now()
    where id = ${app.id} and status in ('DRAFT', 'CHANGES_NEEDED')`;
  const { ip } = await clientInfo();
  await audit({
    actorId: user.id,
    action: resubmitted ? 'application.resubmitted' : 'application.submitted',
    targetType: 'application',
    targetId: app.id,
    ip,
  });
  await trySms(
    user.phone,
    `Sanwaro: we received your salon application ${app.refCode}. Our team will verify it within 2 working days.`
  );
  const sent = (await getLatestApplication(user.id))!;
  await mailApplicationReceived(sent, user.id, resubmitted);
  await mailAdminsNewApplication(sent, resubmitted);
  revalidatePath('/partner/register');
  return { ok: true, application: (await getLatestApplication(user.id))! };
}
