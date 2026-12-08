'use client';

/** Shrinks photos in the browser before upload (phone photos are often 5–10 MB). */
async function shrinkImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not read photo'))),
      'image/jpeg',
      quality
    )
  );
}

export async function uploadFile(file: File, opts: { private?: boolean } = {}): Promise<string> {
  const body = new FormData();
  const blob = file.type === 'application/pdf' ? file : await shrinkImage(file);
  body.append('file', blob, file.name.replace(/\.\w+$/, '') + (blob === file ? '' : '.jpg'));
  if (opts.private) body.append('private', '1');
  const res = await fetch('/api/uploads', { method: 'POST', body });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !json.id) throw new Error(json.error ?? 'Upload failed');
  return json.id;
}

export const uploadUrl = (id: string) => `/api/uploads/${id}`;
