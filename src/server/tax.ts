import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';

/** GST settings. Off by default: most small salons are not GST registered. */

export interface TaxSettings {
  gstEnabled: boolean;
  gstin: string;
  gstRate: number;
}

export const GST_RATES = [5, 12, 18, 28] as const;

export async function getTaxSettings(salonId: string): Promise<TaxSettings> {
  const [r] = await sql<TaxSettings[]>`
    select gst_enabled as "gstEnabled", coalesce(gstin, '') as gstin, gst_rate::float8 as "gstRate"
    from salons where id = ${salonId}`;
  return r;
}

const taxInput = z
  .object({
    gstEnabled: z.boolean(),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === '' || /^[0-9]{2}[A-Z0-9]{13}$/.test(v), {
        message: 'A GSTIN is 15 characters, like 21ABCDE1234F1Z5.',
      }),
    gstRate: z.number().refine((n) => (GST_RATES as readonly number[]).includes(n), 'Pick a rate'),
  })
  .refine((v) => !v.gstEnabled || v.gstin !== '', {
    message: 'Enter your GSTIN to charge GST.',
    path: ['gstin'],
  });

export async function updateTaxSettings(salonId: string, actorId: string, input: unknown) {
  const parsed = taxInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;
  await sql`update salons set gst_enabled = ${d.gstEnabled}, gstin = ${d.gstin || null},
              gst_rate = ${d.gstRate}, updated_at = now() where id = ${salonId}`;
  await audit({
    actorId,
    action: 'salon.tax_updated',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { gstEnabled: d.gstEnabled, gstRate: d.gstRate },
  });
  return { ok: true as const };
}
