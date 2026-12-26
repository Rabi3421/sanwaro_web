// Runs the automated tests on a throwaway local Postgres (with PostGIS), never on a shared one.
//   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm test [name…]
// 1. builds a new database from db/migrations and adds made-up salons (tests/fixtures.mjs)
// 2. gives each tests/*.test.mts its own copy of it and runs a few at a time
import { spawn } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import postgres from 'postgres';

const base = process.env.TEST_DATABASE_URL;
if (!base) {
  console.error('Set TEST_DATABASE_URL to a local Postgres with PostGIS. See docs/TESTING.md.');
  process.exit(1);
}
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname)) {
  console.error('TEST_DATABASE_URL must be on this computer: tests create and drop databases.');
  process.exit(1);
}
const urlFor = (db) => {
  const u = new URL(base);
  u.pathname = `/${db}`;
  return u.toString();
};
const env = (db) => ({
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: urlFor(db),
  APP_URL: 'http://localhost:4028',
  AUTH_SECRET: 'test-only-secret-not-used-anywhere-else',
  // Never send anything for real from a test.
  SMTP_HOST: '',
  META_WA_TOKEN: '',
  RAZORPAY_KEY_ID: '',
  RAZORPAY_KEY_SECRET: '',
  SUPABASE_URL: '',
  SUPABASE_SECRET_KEY: '',
});
const run = (args, db) =>
  new Promise((resolve) => {
    const p = spawn(process.execPath, args, { env: env(db) });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });

const TEMPLATE = 'sanwaro_test_template';

/** Some computers have Postgres but can't load PostGIS (e.g. Windows blocks unsigned files). */
async function hasPostgis() {
  if (process.env.CI) return true; // never fall back in the checks that count
  const db = postgres(urlFor(TEMPLATE), { max: 1, onnotice: () => {} });
  try {
    await db.begin(async (tx) => {
      await tx.unsafe('create extension postgis');
      throw new Error('works');
    });
  } catch (e) {
    return e.message === 'works';
  } finally {
    await db.end();
  }
}
async function migrateWithStandIn() {
  const db = postgres(urlFor(TEMPLATE), { max: 1, onnotice: () => {} });
  try {
    await db.unsafe(await readFile('tests/postgis-standin.sql', 'utf8'));
    await db.unsafe(
      'create table schema_migrations (name text primary key, applied_at timestamptz not null default now())'
    );
    for (const f of (await readdir('db/migrations')).sort()) {
      if (f === '0000_enable_postgis.sql') continue;
      const body = (await readFile(`db/migrations/${f}`, 'utf8'))
        .replace('geography(Point, 4326)', 'geography')
        .replace(/CREATE INDEX [^;]*USING gist \("location"\);?/i, '');
      await db
        .begin((tx) => tx.unsafe(body))
        .catch((e) => {
          throw new Error(`${f}: ${e.message}`);
        });
    }
  } finally {
    await db.end();
  }
}
const only = process.argv.slice(2);
const files = (await readdir('tests'))
  .filter((f) => f.endsWith('.test.mts') && (!only.length || only.some((o) => f.includes(o))))
  .sort();
const admin = postgres(base, { max: 1, onnotice: () => {} });
let failed = 0;
try {
  await admin.unsafe(`drop database if exists ${TEMPLATE} with (force)`);
  await admin.unsafe(`create database ${TEMPLATE}`);
  // Supabase roles look in both schemas; do the same here.
  await admin.unsafe(`alter database ${TEMPLATE} set search_path = public, extensions`);
  const real = await hasPostgis();
  if (!real) await migrateWithStandIn();
  for (const step of [...(real ? ['scripts/db-migrate.mjs'] : []), 'tests/fixtures.mjs']) {
    const r = await run([step], TEMPLATE);
    if (r.code) throw new Error(`${step} failed\n${r.out}`);
  }
  console.log(`new database built from the migrations (${real ? 'PostGIS' : 'PostGIS stand-in'})`);

  const queue = files.map((f, i) => [f, `sanwaro_test_${i}`]);
  const makeCopy = async (db) => {
    await admin.unsafe(`drop database if exists ${db} with (force)`);
    await admin.unsafe(`create database ${db} template ${TEMPLATE}`);
    await admin.unsafe(`alter database ${db} set search_path = public, extensions`);
  };
  for (const [, db] of queue) await makeCopy(db);
  const worker = async () => {
    for (let job; (job = queue.shift());) {
      const [file, db] = job;
      const t = Date.now();
      const r = await run(
        [
          'node_modules/tsx/dist/cli.mjs',
          '--conditions=react-server',
          '--tsconfig',
          'tsconfig.json',
          `tests/${file}`,
        ],
        db
      );
      const ok = r.code === 0 && r.out.includes('ALL CHECKS PASSED');
      if (!ok) failed++;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${file} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
      if (!ok || process.env.VERBOSE) console.log(r.out);
      await admin.unsafe(`drop database if exists ${db} with (force)`);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
} catch (e) {
  failed++;
  console.error(e.message);
} finally {
  await admin.unsafe(`drop database if exists ${TEMPLATE} with (force)`).catch(() => {});
  await admin.end();
}
console.log(failed ? `${failed} FAILED` : `all ${files.length} test files passed`);
process.exit(failed ? 1 : 0);
