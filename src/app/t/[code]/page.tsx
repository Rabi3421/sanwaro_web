import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getTracking } from '@/server/queue';
import { formatWait } from '@/lib/queue';
import AutoRefresh from './AutoRefresh';

export const metadata: Metadata = { title: 'Your token', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Public live token page, opened from the WhatsApp link. No login needed. */
export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const t = await getTracking(code);
  if (!t) notFound();

  const done =
    t.status === 'COMPLETED' || t.status === 'CANCELLED' || t.status === 'NO_SHOW' || !t.isToday;
  const headline =
    t.status === 'IN_SERVICE'
      ? 'You’re being served now'
      : t.status === 'WAITING'
        ? t.ahead === 0
          ? 'You’re next!'
          : `${t.ahead} ${t.ahead === 1 ? 'person' : 'people'} ahead of you`
        : t.status === 'COMPLETED'
          ? 'Thanks for visiting!'
          : 'This token is closed';

  return (
    <main className="flex min-h-screen flex-col items-center bg-background px-5 py-10">
      {!done && <AutoRefresh seconds={20} />}
      <Image src="/assets/brand/logo-terracotta.png" alt="Sanwaro" width={120} height={34} />
      <div className="mt-8 w-full max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-card">
        <p className="font-semibold text-foreground">{t.salonName}</p>
        <p className="text-sm text-muted-foreground">{t.salonAddress}</p>
        {t.token > 0 && (
          <>
            <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Your token
            </p>
            <p className="font-display text-8xl font-semibold leading-none text-primary">
              {t.token}
            </p>
          </>
        )}
        <p className="mt-6 text-xl font-bold text-foreground">{headline}</p>
        {t.status === 'WAITING' && (
          <p className="mt-2 text-muted-foreground">
            {t.waitMin !== null
              ? `Estimated wait ${formatWait(t.waitMin)}`
              : 'Wait time will show soon'}
            {t.stylistName && ` · likely with ${t.stylistName}`}
          </p>
        )}
        {t.status === 'IN_SERVICE' && t.stylistName && (
          <p className="mt-2 text-muted-foreground">with {t.stylistName}</p>
        )}
        {t.services.length > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">{t.services.join(' · ')}</p>
        )}
      </div>
      {!done && (
        <p className="mt-6 max-w-sm text-center text-sm text-muted-foreground">
          This page updates by itself. Please be back at the salon a few minutes before your turn.
        </p>
      )}
    </main>
  );
}
