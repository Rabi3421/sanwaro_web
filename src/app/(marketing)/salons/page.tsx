import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import Icon from '@/components/ui/AppIcon';
import { Input, Select } from '@/components/ui/Field';
import SalonResultCard from '@/components/booking/SalonResultCard';
import { placeHref } from '@/components/booking/labels';
import { getCurrentUser } from '@/server/auth/session';
import { cityCenters, findPlace, listNearby, type NearbySort, type Serves } from '@/server/booking';
import { RADIUS_KM } from '@/lib/slots';
import { cn } from '@/lib/cn';
import LocationPicker, { RememberPlace } from './LocationPicker';
import MapView from './MapView';

export const metadata: Metadata = {
  title: 'Find a salon near you',
  description: 'Salons, barbers and beauty parlours within 50 km. See prices and book a time.',
};

type SP = {
  lat?: string;
  lng?: string;
  place?: string;
  where?: string;
  q?: string;
  serves?: string;
  open?: string;
  sort?: string;
  view?: string;
};

const SERVES: { value: '' | Serves; label: string }[] = [
  { value: '', label: 'Everyone' },
  { value: 'MEN', label: 'Men' },
  { value: 'WOMEN', label: 'Women' },
];

export default async function SalonsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const lat = Number(sp.lat);
  const lng = Number(sp.lng);
  const hasPoint =
    sp.lat !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;

  let notFound = false;
  if (sp.where && !hasPoint) {
    const p = await findPlace(sp.where);
    if (p) redirect(placeHref(p));
    notFound = true;
  }

  const myBookings = user && (
    <Link
      href="/bookings"
      className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dark"
    >
      <Icon name="CalendarDaysIcon" size={16} /> My bookings
    </Link>
  );
  const top = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Book a salon</p>
      {myBookings}
    </div>
  );

  if (!hasPoint) {
    return (
      <main className="min-h-screen bg-background px-5 pb-20 pt-24 md:px-8 md:pt-32">
        <div className="mx-auto max-w-5xl">
          <div className="flex min-h-5 justify-end">{myBookings}</div>
          <p className="mt-2 text-center text-xs font-bold uppercase tracking-widest text-primary">
            Book a salon
          </p>
          <h1 className="mx-auto mt-3 max-w-2xl text-center font-display text-4xl font-semibold leading-tight text-foreground md:text-5xl">
            Salons near you, <span className="italic text-primary">ready to book.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-center text-muted-foreground">
            See every salon on Sanwaro within {RADIUS_KM} km, compare prices, pick your stylist and
            a time. No calls, no waiting in line.
          </p>
          <div className="mt-10">
            <LocationPicker
              cities={await cityCenters()}
              where={sp.where ?? ''}
              notFound={notFound}
            />
          </div>
        </div>
      </main>
    );
  }

  const place = (sp.place ?? 'Selected place').slice(0, 40);
  const q = (sp.q ?? '').slice(0, 40);
  const serves = SERVES.find((s) => s.value && s.value === sp.serves)?.value || null;
  const open = sp.open === '1';
  const sort: NearbySort = sp.sort === 'price' ? 'price' : 'near';
  const view = sp.view === 'map' ? 'map' : 'list';
  const salons = await listNearby({ lat, lng, q, serves, open, sort });
  const base = { label: place, lat, lng };
  const keep = (extra: Record<string, string>) => {
    const p: Record<string, string> = {};
    if (q) p.q = q;
    if (serves) p.serves = serves;
    if (open) p.open = '1';
    if (sort !== 'near') p.sort = sort;
    if (view !== 'list') p.view = view;
    return placeHref(base, { ...p, ...extra });
  };
  const filtered = Boolean(q || serves || open);

  return (
    <main className="min-h-screen bg-background px-5 pb-20 pt-24 md:px-8 md:pt-28">
      <RememberPlace label={place} lat={lat} lng={lng} />
      <div className="mx-auto max-w-6xl">
        {top}
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              Salons near {place}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {salons.length} {salons.length === 1 ? 'salon' : 'salons'} within {RADIUS_KM} km
              {filtered && ' matching your filters'} ·{' '}
              <Link href="/salons" className="font-semibold text-primary hover:text-primary-dark">
                Change place
              </Link>
            </p>
          </div>
          <div className="flex rounded-full bg-muted p-1" role="tablist" aria-label="View">
            {(['list', 'map'] as const).map((v) => (
              <Link
                key={v}
                role="tab"
                aria-selected={view === v}
                href={keep({ view: v === 'list' ? '' : v })}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold capitalize transition-colors',
                  view === v
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon name={v === 'list' ? 'ListBulletIcon' : 'MapIcon'} size={16} />
                {v}
              </Link>
            ))}
          </div>
        </div>

        <form action="/salons" className="mt-6 flex flex-wrap items-center gap-3">
          <input type="hidden" name="lat" value={lat.toFixed(5)} />
          <input type="hidden" name="lng" value={lng.toFixed(5)} />
          <input type="hidden" name="place" value={place} />
          {view === 'map' && <input type="hidden" name="view" value="map" />}
          <Input
            name="q"
            defaultValue={q}
            label="Search salons or services"
            hideLabel
            placeholder="Salon or service, e.g. facial"
            icon="MagnifyingGlassIcon"
            containerClassName="min-w-[220px] flex-1"
          />
          <Select name="serves" defaultValue={serves ?? ''} label="Who for" hideLabel>
            {SERVES.map((s) => (
              <option key={s.label} value={s.value}>
                For: {s.label}
              </option>
            ))}
          </Select>
          <Select name="sort" defaultValue={sort} label="Sort" hideLabel>
            <option value="near">Sort: Nearest</option>
            <option value="price">Sort: Lowest price</option>
          </Select>
          <label className="flex h-12 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              name="open"
              value="1"
              defaultChecked={open}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            Open now
          </label>
          <button className="h-12 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
            Apply
          </button>
        </form>

        {salons.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <Icon
              name="BuildingStorefrontIcon"
              size={36}
              className="mx-auto text-muted-foreground"
            />
            <p className="mt-3 font-display text-2xl font-semibold text-foreground">
              {filtered ? 'Nothing matches' : `No salons within ${RADIUS_KM} km yet`}
            </p>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              {filtered
                ? 'Try fewer filters or another service name.'
                : 'Sanwaro is growing city by city. Know a good salon nearby? Tell them about us.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm font-semibold">
              {filtered ? (
                <Link href={placeHref(base)} className="text-primary hover:text-primary-dark">
                  Clear filters
                </Link>
              ) : (
                <Link href="/for-business" className="text-primary hover:text-primary-dark">
                  Invite your salon
                </Link>
              )}
            </div>
          </div>
        ) : view === 'map' ? (
          <div className="mt-6">
            <MapView
              center={[lat, lng]}
              radiusKm={RADIUS_KM}
              salons={salons.map((s) => ({
                slug: s.slug,
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                km: s.km,
                fromPrice: s.fromPrice,
                bookable: s.bookable,
                href: `/s/${s.slug}`,
              }))}
            />
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {salons.map((s) => (
              <li key={s.id}>
                <SalonResultCard salon={s} href={`/s/${s.slug}`} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
