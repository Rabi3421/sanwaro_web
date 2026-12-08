import 'server-only';
import { headers } from 'next/headers';

export async function clientInfo() {
  const h = await headers();
  return {
    ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? null,
    userAgent: h.get('user-agent')?.slice(0, 300) ?? null,
  };
}
