import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Avatar from '@/components/ui/Avatar';
import Icon from '@/components/ui/AppIcon';
import {
  CATEGORY_LABEL,
  SERVES_LABEL,
  directionsUrl,
  weeklyOffText,
} from '@/components/booking/labels';
import { getPublicSalon } from '@/server/booking';
import { publicOffers } from '@/server/offers';
import { publicReviews } from '@/server/reviews';
import StarRating from '@/components/ui/StarRating';
import { offerHeadline } from '@/lib/offers';
import { formatPhone } from '@/server/phone';
import { serviceCategories } from '@/data/serviceCategories';
import { minutesLabel, toMinutes } from '@/lib/slots';
import { cn } from '@/lib/cn';
import type { StaffColorIndex } from '@/types/partner';

const categoryName = (slug: string) => serviceCategories.find((c) => c.slug === slug)?.name ?? slug;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const salon = await getPublicSalon((await params).slug);
  if (!salon) return { title: 'Salon not found' };
  return {
    title: `${salon.name}, ${salon.city}`,
    description:
      salon.description ??
      `${CATEGORY_LABEL[salon.category] ?? 'Salon'} in ${salon.city}. See prices and book a time on Sanwaro.`,
  };
}

export default async function SalonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const salon = await getPublicSalon(slug);
  if (!salon) notFound();
  const [offers, rated] = await Promise.all([publicOffers(salon.id), publicReviews(salon.id)]);

  const bookable = salon.stylists.length > 0 && salon.services.length > 0;
  const photos = [...salon.photos].sort((a, b) =>
    a.kind === 'front' ? -1 : b.kind === 'front' ? 1 : 0
  );
  const groups = [...new Set(salon.services.map((s) => s.category))].map((c) => ({
    category: c,
    items: salon.services.filter((s) => s.category === c),
  }));
  const hours = `${minutesLabel(toMinutes(salon.opensAt))} – ${minutesLabel(toMinutes(salon.closesAt))}`;
  const bookHref = `/s/${salon.slug}/book`;

  return (
    <main className="min-h-screen bg-background px-5 pb-24 pt-24 md:px-8 md:pt-28">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/salons"
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <Icon name="ChevronLeftIcon" size={16} /> Salons near you
        </Link>

        {/* Photos */}
        <div
          className={cn(
            'mt-4 grid gap-2 overflow-hidden rounded-3xl',
            photos.length > 1 ? 'h-64 grid-cols-4 grid-rows-2 md:h-80' : 'h-48 md:h-64'
          )}
        >
          {photos.length === 0 ? (
            <div
              aria-hidden="true"
              className="flex h-full items-center justify-center bg-primary-soft font-display text-7xl font-semibold text-primary"
            >
              {salon.name.charAt(0)}
            </div>
          ) : (
            photos.slice(0, 5).map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p.id}
                src={`/api/uploads/${p.id}`}
                alt={i === 0 ? `${salon.name} shop front` : `Inside ${salon.name}`}
                className={cn(
                  'h-full w-full object-cover',
                  photos.length > 1 && i === 0 && 'col-span-2 row-span-2',
                  photos.length > 1 && i > 0 && (photos.length < 4 ? 'col-span-2' : '')
                )}
              />
            ))
          )}
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-semibold text-foreground">{salon.name}</h1>
            <p className="mt-2 text-muted-foreground">
              {CATEGORY_LABEL[salon.category] ?? salon.category} · For{' '}
              {SERVES_LABEL[salon.genderType].toLowerCase()} · {salon.city}
            </p>
            {rated.count > 0 && (
              <a
                href="#reviews"
                className="mt-2 inline-flex items-center gap-2 text-sm hover:underline"
              >
                <StarRating value={rated.avg} size={16} />
                <span className="font-bold text-foreground">{rated.avg.toFixed(1)}</span>
                <span className="text-muted-foreground">
                  ({rated.count} review{rated.count === 1 ? '' : 's'})
                </span>
              </a>
            )}
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  salon.openNow ? 'bg-success' : 'bg-muted-foreground'
                )}
                aria-hidden="true"
              />
              <span
                className={
                  salon.openNow
                    ? 'font-semibold text-success-foreground'
                    : 'font-semibold text-muted-foreground'
                }
              >
                {salon.openNow ? 'Open now' : 'Closed now'}
              </span>
              <span className="text-muted-foreground">
                · {hours} · {weeklyOffText(salon.weeklyOff)}
              </span>
            </p>
            {salon.description && (
              <p className="mt-5 max-w-2xl leading-relaxed text-foreground">{salon.description}</p>
            )}

            {offers.length > 0 && (
              <section className="mt-8" aria-labelledby="offers">
                <h2 id="offers" className="font-display text-2xl font-semibold text-foreground">
                  Offers
                </h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {offers.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-center gap-4 rounded-2xl border border-dashed border-primary bg-primary-soft/40 p-4"
                    >
                      <Icon name="TicketIcon" size={28} className="flex-shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="font-bold text-foreground">{o.name}</p>
                        <p className="text-sm text-primary-dark">
                          {offerHeadline(o)}
                          {o.minBill > 0 && ` on bills over ₹${o.minBill.toLocaleString('en-IN')}`}
                          {o.newClientsOnly && ' · first visit'}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {o.code ? (
                            <>
                              Show code <span className="font-mono font-bold">{o.code}</span> at the
                              salon
                            </>
                          ) : (
                            'Ask at the salon'
                          )}
                          {o.endsOn &&
                            ` · till ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(`${o.endsOn}T00:00:00`))}`}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="mt-10" aria-labelledby="menu">
              <h2 id="menu" className="font-display text-2xl font-semibold text-foreground">
                Services & prices
              </h2>
              {groups.length === 0 ? (
                <p className="mt-3 text-muted-foreground">This salon hasn’t added its menu yet.</p>
              ) : (
                <div className="mt-4 space-y-6">
                  {groups.map((g) => (
                    <div key={g.category}>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {categoryName(g.category)}
                      </h3>
                      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                        {g.items.map((s) => (
                          <li key={s.id} className="flex items-center gap-4 px-5 py-3.5">
                            {s.photoId && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/uploads/${s.photoId}`}
                                alt=""
                                loading="lazy"
                                className="h-14 w-14 flex-shrink-0 rounded-xl object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-foreground">{s.name}</p>
                              <p className="text-sm text-muted-foreground">{s.durationMin} min</p>
                            </div>
                            <span className="text-right font-display text-lg font-semibold tabular-nums text-foreground">
                              ₹{s.price}
                              {s.mrp && s.mrp > s.price ? (
                                <s className="block font-sans text-xs font-normal text-muted-foreground">
                                  ₹{s.mrp}
                                </s>
                              ) : null}
                            </span>
                            {bookable && (
                              <Link
                                href={`${bookHref}?services=${s.id}`}
                                aria-label={`Book ${s.name}`}
                                className="rounded-full border border-border px-3.5 py-1.5 text-xs font-bold text-primary transition-colors hover:border-primary hover:bg-primary-soft"
                              >
                                Book
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {salon.stylists.length > 0 && (
              <section className="mt-10" aria-labelledby="team">
                <h2 id="team" className="font-display text-2xl font-semibold text-foreground">
                  Stylists
                </h2>
                <ul className="mt-4 flex flex-wrap gap-3">
                  {salon.stylists.map((s, i) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-2.5 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4"
                    >
                      <Avatar
                        name={s.name}
                        size="sm"
                        colorIndex={((i % 6) + 1) as StaffColorIndex}
                      />
                      <span className="font-semibold text-foreground">{s.name}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {rated.count > 0 && (
              <section className="mt-10 scroll-mt-28" id="reviews" aria-labelledby="reviews-title">
                <h2
                  id="reviews-title"
                  className="flex items-center gap-3 font-display text-2xl font-semibold text-foreground"
                >
                  Reviews
                  <span className="flex items-center gap-1.5 font-sans text-base font-normal text-muted-foreground">
                    <StarRating value={rated.avg} size={16} /> {rated.avg.toFixed(1)} from{' '}
                    {rated.count}
                  </span>
                </h2>
                <ul className="mt-4 space-y-3">
                  {rated.reviews.map((v) => (
                    <li key={v.id} className="rounded-2xl border border-border bg-card p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{v.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat('en-IN', {
                            month: 'short',
                            year: 'numeric',
                          }).format(new Date(v.createdAt))}
                        </span>
                      </div>
                      <StarRating value={v.rating} size={14} className="mt-1" />
                      {v.body && (
                        <p className="mt-2 whitespace-pre-line text-foreground">{v.body}</p>
                      )}
                      {v.reply && (
                        <div className="mt-3 rounded-xl border-l-4 border-primary bg-primary-soft/40 px-4 py-2.5 text-sm">
                          <p className="text-xs font-bold text-primary-dark">
                            Reply from {salon.name}
                          </p>
                          <p className="mt-0.5 whitespace-pre-line text-foreground">{v.reply}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Only clients billed at this salon can review it, from their receipt.
                </p>
              </section>
            )}
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-3xl border border-border bg-card p-6 shadow-card">
              {bookable ? (
                <>
                  <p className="font-display text-2xl font-semibold text-foreground">Book a time</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pick services, a stylist and a time in the next 7 days. Pay at the salon.
                  </p>
                  <Link
                    href={bookHref}
                    className="btn-primary mt-5 flex h-12 items-center justify-center rounded-full text-sm"
                  >
                    Book a time
                  </Link>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl font-semibold text-foreground">Walk in</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    This salon doesn’t take online bookings yet. Visit during opening hours.
                  </p>
                </>
              )}
              <dl className="mt-6 space-y-3 border-t border-border pt-5 text-sm">
                <div className="flex gap-3">
                  <dt className="sr-only">Address</dt>
                  <Icon
                    name="MapPinIcon"
                    size={18}
                    className="mt-0.5 flex-shrink-0 text-muted-foreground"
                  />
                  <dd className="text-foreground">
                    {[salon.address, salon.city, salon.pincode].filter(Boolean).join(', ')}
                  </dd>
                </div>
                <div className="flex gap-3">
                  <dt className="sr-only">Hours</dt>
                  <Icon
                    name="ClockIcon"
                    size={18}
                    className="mt-0.5 flex-shrink-0 text-muted-foreground"
                  />
                  <dd className="text-foreground">
                    {hours}
                    <span className="block text-muted-foreground">
                      {weeklyOffText(salon.weeklyOff)}
                    </span>
                  </dd>
                </div>
                {salon.phone && (
                  <div className="flex gap-3">
                    <dt className="sr-only">Phone</dt>
                    <Icon
                      name="PhoneIcon"
                      size={18}
                      className="mt-0.5 flex-shrink-0 text-muted-foreground"
                    />
                    <dd>
                      <a
                        href={`tel:${salon.phone}`}
                        className="font-semibold text-primary hover:text-primary-dark"
                      >
                        {formatPhone(salon.phone)}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
              <a
                href={directionsUrl(salon.lat, salon.lng, `${salon.address}, ${salon.city}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 flex h-11 items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold text-foreground transition-colors hover:border-primary"
              >
                <Icon name="ArrowTopRightOnSquareIcon" size={16} /> Get directions
              </a>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
