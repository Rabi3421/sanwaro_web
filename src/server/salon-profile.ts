import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { normalizeIndianPhone } from './phone';
import { paymentsStep, salonStep } from '@/lib/onboarding';

/** What the owner can change about their salon after approval. */

export interface SalonProfile {
  slug: string;
  salonName: string;
  category: string;
  genderType: string;
  description: string;
  phone: string;
  /** Where replies to emails sent for the salon go (e.g. team logins). */
  email: string;
  address: string;
  city: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
  opensAt: string;
  closesAt: string;
  weeklyOff: number[];
  photos: { id: string; kind: string }[];
  upiId: string;
}

export async function getSalonProfile(salonId: string): Promise<SalonProfile | null> {
  const [row] = await sql<SalonProfile[]>`
    select slug, name as "salonName", category, gender_type as "genderType",
           coalesce(description, '') as description, coalesce(phone, '') as phone,
           coalesce(email, '') as email, address, city, coalesce(pincode, '') as pincode,
           ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng,
           to_char(opens_at, 'HH24:MI') as "opensAt", to_char(closes_at, 'HH24:MI') as "closesAt",
           weekly_off::int[] as "weeklyOff", photos, coalesce(upi_id, '') as "upiId"
    from salons where id = ${salonId}`;
  return row ?? null;
}

const fileRef = z.object({
  id: z.string().uuid(),
  kind: z.enum(['front', 'inside', 'logo', 'other']),
});

export const profileInput = salonStep.and(
  z.object({
    description: z.string().trim().max(500, 'Keep it under 500 characters'),
    phone: z.string().trim().min(1, 'Enter a number customers can call'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(200)
      .optional()
      .transform((v) => v || '')
      .refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Enter a valid email'),
    upiId: paymentsStep.shape.upiId,
    photos: z.array(fileRef).max(12, 'Up to 12 photos'),
  })
);

export type ProfileResult =
  { ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

export async function updateSalonProfile(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<ProfileResult> {
  const parsed = profileInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;
  const phone = normalizeIndianPhone(d.phone);
  if (!phone) return { ok: false, fieldErrors: { phone: 'Enter a valid 10-digit mobile number' } };

  // Photos must be ones this salon already has, or that this owner just uploaded.
  const [current] = await sql<
    { photos: { id: string }[] }[]
  >`select photos from salons where id = ${salonId}`;
  const known = new Set((current?.photos ?? []).map((p) => p.id));
  const fresh = d.photos.map((p) => p.id).filter((id) => !known.has(id));
  if (fresh.length) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from uploads
      where id = any(${fresh}::uuid[]) and owner_user_id = ${actorId} and not is_private`;
    if (n !== fresh.length)
      return { ok: false, error: 'Some photos could not be found. Upload them again.' };
  }
  const front = d.photos.find((p) => p.kind === 'front');

  await sql`
    update salons set name = ${d.salonName}, category = ${d.category}, gender_type = ${d.genderType},
      description = ${d.description || null}, phone = ${phone}, email = ${d.email || null}, address = ${d.address}, city = ${d.city},
      pincode = ${d.pincode},
      location = ST_SetSRID(ST_MakePoint(${d.lng}::float8, ${d.lat}::float8), 4326)::geography,
      opens_at = ${d.opensAt}::time, closes_at = ${d.closesAt}::time, weekly_off = ${d.weeklyOff}::smallint[],
      upi_id = ${d.upiId}, photos = ${sql.json(d.photos)},
      cover_image = ${front ? `/api/uploads/${front.id}` : null}, updated_at = now()
    where id = ${salonId}`;
  await audit({
    actorId,
    action: 'salon.updated',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { name: d.salonName, upiId: d.upiId, city: d.city },
  });
  return { ok: true };
}
