import 'server-only';
import { sql } from './db';

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  salonId?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

/** Append-only record of who did what. Never blocks the main action on failure. */
export async function audit(e: AuditEntry): Promise<void> {
  try {
    await sql`
      insert into audit_log (actor_id, action, target_type, target_id, salon_id, meta, ip)
      values (${e.actorId}, ${e.action}, ${e.targetType ?? null}, ${e.targetId ?? null},
              ${e.salonId ?? null}, ${sql.json((e.meta ?? {}) as never)}, ${e.ip ?? null})`;
  } catch (err) {
    console.error('audit failed', e.action, err);
  }
}
