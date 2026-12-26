// Moves files kept in the database to Supabase Storage. Safe to stop and run again.
//   npm run uploads:move              shows what would move; changes nothing
//   npm run uploads:move -- --apply   creates the private bucket if needed, then for each file:
//                                     uploads it, reads it back, compares, and only then clears
//                                     the copy in the database
import postgres from 'postgres';

const { SUPABASE_URL, SUPABASE_SECRET_KEY: key, DATABASE_URL } = process.env;
if (!SUPABASE_URL || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY first.');
  process.exit(1);
}
const apply = process.argv.includes('--apply');
const root = `${SUPABASE_URL.replace(/\/+$/, '')}/storage/v1`;
const auth = { apikey: key, Authorization: `Bearer ${key}` };
const sql = postgres(DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });

try {
  const waiting =
    await sql`select id, size, is_private from uploads where bytes is not null order by created_at`;
  const mb = waiting.reduce((a, f) => a + f.size, 0) / 1e6;
  console.log(`${waiting.length} files in the database (${mb.toFixed(1)} MB)`);
  if (apply) {
    const bucket = await fetch(`${root}/bucket/uploads`, { headers: auth });
    if (!bucket.ok) {
      const made = await fetch(`${root}/bucket`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'uploads', name: 'uploads', public: false }),
      });
      if (!made.ok) throw new Error(`could not create the bucket (${made.status})`);
    } else if ((await bucket.json()).public) {
      throw new Error('the "uploads" bucket is public; make it private first');
    }
    for (const { id, is_private } of waiting) {
      const [f] = await sql`select mime, bytes from uploads where id = ${id}`;
      const path = `${is_private ? 'private' : 'public'}/${id}`;
      const put = await fetch(`${root}/object/uploads/${path}`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': f.mime, 'x-upsert': 'true' },
        body: f.bytes,
      });
      if (!put.ok) throw new Error(`upload of ${id} failed (${put.status})`);
      const back = await fetch(`${root}/object/authenticated/uploads/${path}`, { headers: auth });
      if (!back.ok || !Buffer.from(await back.arrayBuffer()).equals(f.bytes))
        throw new Error(`${id} did not read back the same`);
      await sql`update uploads set storage_path = ${path}, bytes = null where id = ${id}`;
    }
    console.log(`moved ${waiting.length} files`);
  }
} catch (e) {
  console.error('stopped:', e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
