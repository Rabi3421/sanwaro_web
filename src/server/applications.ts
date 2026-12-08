import 'server-only';
import { sql } from './db';
import type { Application } from '@/lib/onboarding';
import { randomToken } from './crypto';

export const applicationColumns = sql`
  a.id, a.ref_code as "refCode", a.status, u.phone,
  a.owner_name as "ownerName", a.owner_email as "ownerEmail",
  a.salon_name as "salonName", a.category, a.gender_type as "genderType",
  a.address, a.city, a.pincode, a.lat, a.lng,
  to_char(a.opens_at, 'HH24:MI') as "opensAt", to_char(a.closes_at, 'HH24:MI') as "closesAt",
  a.weekly_off::int[] as "weeklyOff", a.photos, a.services, a.chairs, a.staff_count as "staffCount",
  a.upi_id as "upiId", a.gstin, a.documents, a.review_note as "reviewNote",
  a.submitted_at as "submittedAt", a.reviewed_at as "reviewedAt", a.salon_id as "salonId", a.created_at as "createdAt"`;

/** The applicant's newest application (open or closed), if any. */
export async function getLatestApplication(userId: string): Promise<Application | null> {
  const [row] = await sql<Application[]>`
    select ${applicationColumns}
    from salon_applications a join users u on u.id = a.applicant_user_id
    where a.applicant_user_id = ${userId}
    order by a.created_at desc limit 1`;
  return row ?? null;
}

export async function getApplication(id: string): Promise<Application | null> {
  const [row] = await sql<Application[]>`
    select ${applicationColumns}
    from salon_applications a join users u on u.id = a.applicant_user_id
    where a.id = ${id}`;
  return row ?? null;
}

/** Short human reference shown to owners and executives, e.g. SW-7K3QX. */
export function newRefCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomToken(8);
  let out = '';
  for (let i = 0; out.length < 5; i++) out += alphabet[bytes.charCodeAt(i) % alphabet.length];
  return `SW-${out}`;
}

export async function createDraft(userId: string): Promise<Application> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [{ id }] = await sql<{ id: string }[]>`
        insert into salon_applications (ref_code, applicant_user_id)
        values (${newRefCode()}, ${userId}) returning id`;
      return (await getApplication(id))!;
    } catch (e) {
      const code = (e as { code?: string; constraint_name?: string }).constraint_name;
      if (code === 'salon_applications_one_open') return (await getLatestApplication(userId))!;
      if (code !== 'salon_applications_ref_code_key') throw e;
    }
  }
  throw new Error('Could not create application');
}

export function isEditable(status: Application['status']) {
  return status === 'DRAFT' || status === 'CHANGES_NEEDED';
}
