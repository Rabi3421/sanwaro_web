import { NextResponse, type NextRequest } from 'next/server';
import { runDispatch } from '@/server/wa';
import { runPlanReminders } from '@/server/plan-reminders';

/**
 * Run every 5 minutes by the scheduler: queues scheduled campaigns, booking reminders, plan
 * expiry and win-back messages, then sends what is waiting. Also sends Sanwaro plan reminder
 * emails to owners and matches teams to their plan (runPlanReminders). Needs `Authorization: Bearer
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
  const plans = await runPlanReminders().catch((e) => {
    console.error('plan reminders failed', e);
    return { error: String(e) };
  });
  return NextResponse.json({ ...result, plans });
}

export const GET = run;
export const POST = run;
