/**
 * Runs a test inside ONE database transaction that is always rolled back, so tests never
 * leave data behind. The app's `sql` client is swapped for this connection before any app
 * module is imported (they read globalThis.__sanwaroSql).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local --tsconfig tsconfig.json tests/<file>.test.mts
 */
import postgres from 'postgres';

export const fail = (m: string): never => {
  throw new Error('CHECK FAILED: ' + m);
};

export async function rolledBack(fn: (sql: any) => Promise<void>) {
  const real = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1, onnotice: () => {} });
  const conn = await real.reserve();
  await conn`begin`;
  let n = 0;
  const make = (): any => {
    const f: any = (s: any, ...v: any[]) => (conn as any)(s, ...v);
    f.json = real.json;
    f.unsafe = (conn as any).unsafe;
    f.savepoint = async (inner: any) => {
      const name = 'sp' + ++n;
      await conn.unsafe('savepoint ' + name);
      try {
        const r = await inner(f);
        await conn.unsafe('release savepoint ' + name);
        return r;
      } catch (e) {
        await conn.unsafe('rollback to savepoint ' + name);
        throw e;
      }
    };
    f.begin = async (inner: any) => f.savepoint(inner);
    return f;
  };
  (globalThis as any).__sanwaroSql = make();
  console.info = () => {};
  delete process.env.SMTP_HOST;
  try {
    await fn((globalThis as any).__sanwaroSql);
    console.log('ALL CHECKS PASSED');
  } finally {
    await conn`rollback`;
    conn.release();
    await real.end();
    console.log('rolled back');
  }
}
