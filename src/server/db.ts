import 'server-only';
import postgres from 'postgres';

/**
 * One shared Postgres client per running copy of the app.
 *
 * On Vercel many copies run at once, so DATABASE_URL must use Supabase's *transaction* pooler
 * (port 6543), and each copy keeps few connections and lets idle ones go. One long-lived server
 * (your computer) can use the session pooler (port 5432). The code works on both because it
 * keeps nothing on a connection between transactions: no prepared statements (`prepare: false`),
 * and one query at a time on each connection (`max_pipeline: 1`), as the transaction pooler can
 * leave queued ones hanging. DB_POOL_MAX overrides the number of connections.
 *
 * postgres.js sends values untyped, so cast parameters in SQL where the type matters
 * (e.g. `${x}::int`).
 */
const onVercel = !!process.env.VERCEL;
const options = {
  prepare: false,
  max: Number(process.env.DB_POOL_MAX) || (onVercel ? 3 : 5),
  max_pipeline: 1,
  connect_timeout: 10,
  ...(onVercel ? { idle_timeout: 20 } : {}),
  onnotice: () => {},
};

const globalForDb = globalThis as unknown as { __sanwaroSql?: postgres.Sql };

export const sql =
  globalForDb.__sanwaroSql ?? postgres(process.env.DATABASE_URL as string, options);

if (process.env.NODE_ENV !== 'production') globalForDb.__sanwaroSql = sql;

/**
 * Makes transactions that share `name` take turns until each one ends. Use it as the FIRST
 * statement, before any row is locked, so two of them can never wait for each other.
 *   `numbers:<salonId>`  handing out the next token or bill number
 *   `chair:<staffId>`    putting a booking in someone's day
 */
export async function takeTurns(tx: postgres.TransactionSql, name: string) {
  await tx`select pg_advisory_xact_lock(hashtext(${name}))`;
}
