// A database built only from db/migrations: every table is closed to Supabase's public API.
import { check, done, sql } from './live.mts';

const open = await sql`
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`;
check('row security is on for every table in public', open.length === 0, open);
const views = await sql`select viewname from pg_views where schemaname = 'public'`;
check('no views in public (they would skip row security)', views.length === 0, views);
await done();
