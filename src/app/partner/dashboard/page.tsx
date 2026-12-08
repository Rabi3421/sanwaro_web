import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { requireMembership } from '@/server/auth/roles';
import { sql } from '@/server/db';
import { formatClock } from '@/lib/datetime';

export const metadata = { title: 'Overview' };

export default async function PartnerOverview({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { welcome } = await searchParams;
  const { user, membership } = await requireMembership(['OWNER'], '/partner/dashboard');
  const [salon] = await sql<
    {
      slug: string;
      address: string;
      city: string;
      opens_at: string;
      closes_at: string;
      services: number;
      team: number;
      status: string;
    }[]
  >`
    select s.slug, s.address, s.city, to_char(s.opens_at, 'HH24:MI') as opens_at, to_char(s.closes_at, 'HH24:MI') as closes_at, s.status,
      (select count(*)::int from services x where x.salon_id = s.id and x.active) as services,
      (select count(*)::int from salon_members m where m.salon_id = s.id and m.active and m.removed_at is null and m.role <> 'OWNER') as team
    from salons s where s.id = ${membership.salonId}`;

  const steps = [
    { done: true, title: 'Salon verified', text: 'Customers within 50 km can now find you.' },
    {
      done: user.hasPassword,
      title: 'Set a password',
      text: 'Or keep signing in with your mobile number.',
      href: '/partner/dashboard/settings',
    },
    {
      done: salon.team > 0,
      title: 'Add your staff',
      text: 'Give each stylist and receptionist their own login.',
      href: '/partner/dashboard/staff',
    },
  ];

  return (
    <>
      {welcome && (
        <div className="mb-8 rounded-3xl bg-primary-deep p-6 text-white md:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold">
            Welcome to Sanwaro
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold">
            {membership.salonName} is live 🎉
          </h2>
          <p className="mt-2 text-white/80">Your account is ready. Here’s what to do next.</p>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">
            Hello{user.name ? `, ${user.name.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {membership.salonName} · {salon.city}
          </p>
        </div>
        <Badge tone={salon.status === 'ACTIVE' ? 'success' : 'danger'} dot>
          {salon.status === 'ACTIVE' ? 'Live for customers' : 'Suspended'}
        </Badge>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr,360px]">
        <Card>
          <CardHeader title="Getting started" />
          <ol className="mt-4 space-y-4">
            {steps.map((s) => (
              <li key={s.title} className="flex gap-4">
                <span
                  className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-success text-white' : 'bg-muted text-muted-foreground'}`}
                >
                  <Icon name={s.done ? 'CheckIcon' : 'EllipsisHorizontalIcon'} size={16} />
                </span>
                <div>
                  {s.href && !s.done ? (
                    <Link
                      href={s.href}
                      className="font-semibold text-primary hover:text-primary-dark"
                    >
                      {s.title}
                    </Link>
                  ) : (
                    <p className="font-semibold text-foreground">{s.title}</p>
                  )}
                  <p className="text-sm text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <CardHeader title="Your salon" />
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Address</dt>
              <dd className="text-foreground">{salon.address}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Hours</dt>
              <dd className="text-foreground">
                {formatClock(salon.opens_at)} – {formatClock(salon.closes_at)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Services</dt>
              <dd className="text-foreground">{salon.services} listed</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Team</dt>
              <dd className="text-foreground">{salon.team} staff added</dd>
            </div>
          </dl>
        </Card>
      </div>
    </>
  );
}
