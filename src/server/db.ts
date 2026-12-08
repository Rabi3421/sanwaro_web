import 'server-only';
import postgres from 'postgres';

/**
 * One shared Postgres client. DATABASE_URL should use Supabase's *session* pooler
 * (port 5432): this app runs as a long-lived server and sends several queries at
 * once, which the transaction pooler (port 6543) can leave hanging. `prepare: false`
 * keeps it working on either. postgres.js sends values untyped, so cast parameters
 * in SQL where the type matters (e.g. `${x}::int`).
 */
const globalForDb = globalThis as unknown as { __sanwaroSql?: postgres.Sql };

export const sql =
  globalForDb.__sanwaroSql ??
  postgres(process.env.DATABASE_URL as string, { prepare: false, max: 5, onnotice: () => {} });

if (process.env.NODE_ENV !== 'production') globalForDb.__sanwaroSql = sql;
