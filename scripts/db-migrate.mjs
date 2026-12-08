// Applies db/migrations/*.sql in order, once each. Run: npm run db:migrate
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';

const dir = path.join(process.cwd(), 'db', 'migrations');
const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });

try {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;

  // 0000–0002 were applied by the earlier monorepo before this table existed.
  const [{ legacy }] = await sql`select to_regclass('public.salons') is not null as legacy`;
  if (legacy) {
    await sql`insert into schema_migrations (name) values
      ('0000_enable_postgis.sql'), ('0001_init.sql'), ('0002_enable_rls.sql')
      on conflict do nothing`;
  }

  const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (done.has(file)) continue;
    const body = await readFile(path.join(dir, file), 'utf8');
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into schema_migrations (name) values (${file})`;
    });
    console.log('applied', file);
  }
  console.log('migrations up to date');
} catch (e) {
  console.error('migration failed:', e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
