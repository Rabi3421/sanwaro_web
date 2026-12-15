import { NextResponse, type NextRequest } from 'next/server';
import { runDispatch } from '@/server/wa';

/**
 * Run every 5 minutes by the scheduler: queues scheduled campaigns, booking reminders, plan
 * expiry and win-back messages, then sends what is waiting. Needs `Authorization: Bearer
 * $CRON_SECRET`; without a secret set it only answers in development.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function allowed(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== 'production';
  return req.headers.get('authorization') === `Bearer ${secret}`;
}

async function run(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  const result = await runDispatch();
  return NextResponse.json(result);
}

export const GET = run;
export const POST = run;
