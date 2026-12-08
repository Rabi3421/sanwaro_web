import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import { requireUser } from '@/server/auth/session';
import { getDestinations } from '@/server/auth/roles';
import { chooseDestination } from './actions';

export const metadata: Metadata = { title: 'Choose where to go' };

export default async function ChoosePage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  const user = await requireUser('/choose');
  const destinations = await getDestinations(user);

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">
        {user.name ? `Hi ${user.name.split(' ')[0]}` : 'Welcome'}, where to?
      </h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        You have access to more than one place.
      </p>

      {denied && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning-foreground"
        >
          Your account doesn’t have access to that page.
        </p>
      )}

      <div className="mt-8 space-y-3">
        {destinations.map((d) => (
          <form key={d.key} action={chooseDestination}>
            <input type="hidden" name="key" value={d.key} />
            <button
              type="submit"
              className="flex w-full items-center gap-4 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-primary-soft"
            >
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Icon name={d.salonId ? 'BuildingStorefrontIcon' : 'ShieldCheckIcon'} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-foreground">{d.title}</span>
                <span className="block text-sm text-muted-foreground">{d.subtitle}</span>
              </span>
              <Icon name="ChevronRightIcon" size={18} className="text-muted-foreground" />
            </button>
          </form>
        ))}
        <Link
          href="/"
          className="flex w-full items-center gap-4 rounded-2xl border border-dashed border-border p-4 text-left transition-colors hover:bg-muted"
        >
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Icon name="UserIcon" size={22} />
          </span>
          <span className="flex-1">
            <span className="block font-bold text-foreground">Continue as customer</span>
            <span className="block text-sm text-muted-foreground">Find salons and book</span>
          </span>
        </Link>
      </div>

      <form action="/logout" method="post" className="mt-8">
        <button
          type="submit"
          className="text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          Sign out
        </button>
      </form>
    </>
  );
}
