import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { sql } from '@/server/db';
import { getCurrentUser } from '@/server/auth/session';
import { deleteFile, putFile, storageReady } from '@/server/storage';

const MAX_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf'];

/** Upload one file. `private=1` is for ID documents (only uploader + Sanwaro staff can view). */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const [{ recent }] = await sql<{ recent: number }[]>`
    select count(*)::int as recent from uploads
    where owner_user_id = ${user.id} and created_at > now() - interval '1 hour'`;
  if (recent >= 60)
    return NextResponse.json({ error: 'Too many uploads. Try again later.' }, { status: 429 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const isPrivate = form?.get('private') === '1';
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file' }, { status: 400 });
  if (!(isPrivate ? DOC_TYPES : IMAGE_TYPES).includes(file.type)) {
    return NextResponse.json(
      { error: isPrivate ? 'Use a photo or PDF' : 'Use a JPG, PNG or WebP photo' },
      { status: 415 }
    );
  }
  if (file.size > MAX_BYTES)
    return NextResponse.json({ error: 'File is larger than 3 MB' }, { status: 413 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const id = randomUUID();
  const path = storageReady() ? `${isPrivate ? 'private' : 'public'}/${id}` : null;
  if (path) await putFile(path, bytes, file.type);
  try {
    await sql`
      insert into uploads (id, owner_user_id, mime, size, bytes, storage_path, is_private)
      values (${id}, ${user.id}, ${file.type}, ${bytes.length}, ${path ? null : bytes}, ${path}, ${isPrivate})`;
  } catch (e) {
    if (path) await deleteFile(path).catch(() => {}); // don't leave a file nobody can find
    throw e;
  }
  return NextResponse.json({ id });
}
