import Link from 'next/link';
import { notFound } from 'next/navigation';
import Badge from '@/components/ui/Badge';
import Card, { CardHeader } from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { requirePlatformRole } from '@/server/auth/session';
import { getApplication } from '@/server/applications';
import { claimApplication, reviewChecks } from '@/server/review';
import { sql } from '@/server/db';
import { formatPhone } from '@/server/phone';
import { formatClock, formatDateTime } from '@/lib/datetime';
import {
  DOCUMENT_KINDS,
  GENDER_TYPES,
  PHOTO_KINDS,
  SALON_CATEGORIES,
  STATUS_LABEL,
  WEEK_DAYS,
} from '@/lib/onboarding';
import { serviceCategoryBySlug } from '@/data/serviceCategories';
import { statusTone } from '../status';
import ReviewPanel from './ReviewPanel';
import ResendLogin from './ResendLogin';
import EmailList from '@/components/admin/EmailList';
import { applicationEmails, ownerAccountState } from '@/server/email-admin';

export const metadata = { title: 'Review application' };

const UUID = /^[0-9a-f-]{36}$/i;
const label = (list: readonly { value: string; label: string }[], v: string | null) =>
  list.find((x) => x.value === v)?.label ?? '—';

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px,1fr] gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );
}

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const reviewer = await requirePlatformRole(
    ['SUPER_ADMIN', 'EXECUTIVE'],
    `/admin/applications/${id}`
  );

  let app = await getApplication(id);
  if (!app) notFound();
  if (app.status === 'SUBMITTED') {
    await claimApplication(id, reviewer);
    app = (await getApplication(id))!;
  }

  const checks = await reviewChecks(id);
  const [meta] = await sql<{ reviewer: string | null; salon_slug: string | null }[]>`
    select coalesce(r.name, r.email) as reviewer, s.slug as salon_slug
    from salon_applications a left join users r on r.id = a.reviewer_id left join salons s on s.id = a.salon_id
    where a.id = ${id}`;
  const history = await sql<
    { id: number; action: string; created_at: Date; actor: string | null; note: string | null }[]
  >`
    select l.id, l.action, l.created_at, coalesce(u.name, u.email, u.phone) as actor, l.meta->>'note' as note
    from audit_log l left join users u on u.id = l.actor_id
    where l.target_type = 'application' and l.target_id = ${id} order by l.created_at`;

  const [emails, owner] = await Promise.all([
    applicationEmails(id),
    app.status === 'APPROVED' ? ownerAccountState(id) : null,
  ]);
  const isSuper = reviewer.platformRole === 'SUPER_ADMIN';
  const open = app.status === 'IN_REVIEW' || app.status === 'SUBMITTED';
  const blockers = [
    checks.email_clash && `${app.ownerEmail} already belongs to another account. Ask for changes.`,
  ].filter(Boolean) as string[];
  const mapsUrl = app.lat !== null ? `https://www.google.com/maps?q=${app.lat},${app.lng}` : null;

  return (
    <>
      <Link
        href="/admin/applications"
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <Icon name="ArrowLeftIcon" size={16} /> All applications
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">
            {app.salonName ?? 'Unnamed salon'}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {app.refCode} · submitted {formatDateTime(app.submittedAt)}
            {meta.reviewer && ` · reviewer ${meta.reviewer}`}
          </p>
        </div>
        <Badge tone={statusTone[app.status]} dot>
          {STATUS_LABEL[app.status]}
        </Badge>
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr,380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Photos" description={`${app.photos.length} uploaded`} />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {app.photos.map((p) => (
                <a
                  key={p.id}
                  href={`/api/uploads/${p.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/uploads/${p.id}`}
                    alt={p.kind}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                    {label(PHOTO_KINDS, p.kind)}
                  </span>
                </a>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Owner" />
            <dl className="mt-2 divide-y divide-border">
              <Row k="Name">{app.ownerName}</Row>
              <Row k="Mobile">
                <a href={`tel:${app.phone}`} className="font-semibold text-primary">
                  {formatPhone(app.phone)}
                </a>{' '}
                <Badge tone="success" size="sm">
                  OTP verified
                </Badge>
              </Row>
              <Row k="Email">
                {app.ownerEmail}{' '}
                {checks.email_clash && (
                  <Badge tone="danger" size="sm">
                    Used by another account
                  </Badge>
                )}
              </Row>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Salon" />
            <dl className="mt-2 divide-y divide-border">
              <Row k="Type">
                {label(SALON_CATEGORIES, app.category)} · serves{' '}
                {label(GENDER_TYPES, app.genderType).toLowerCase()}
              </Row>
              <Row k="Address">
                {app.address}, {app.city} {app.pincode}
              </Row>
              <Row k="Map pin">
                {mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-primary"
                  >
                    Open in Google Maps ({app.lat?.toFixed(5)}, {app.lng?.toFixed(5)})
                  </a>
                ) : (
                  '—'
                )}
              </Row>
              <Row k="Hours">
                {formatClock(app.opensAt)} – {formatClock(app.closesAt)}
                {app.weeklyOff.length > 0 &&
                  ` · closed ${app.weeklyOff.map((d) => WEEK_DAYS[d]).join(', ')}`}
              </Row>
              <Row k="Size">
                {app.chairs} chairs · {app.staffCount} people
              </Row>
              <Row k="UPI ID">{app.upiId}</Row>
              <Row k="GSTIN">{app.gstin || '—'}</Row>
              <Row k="Documents">
                {app.documents.length === 0
                  ? 'None uploaded'
                  : app.documents.map((d) => (
                      <a
                        key={d.id}
                        href={`/api/uploads/${d.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mr-3 inline-flex items-center gap-1 font-semibold text-primary"
                      >
                        <Icon name="DocumentTextIcon" size={16} /> {label(DOCUMENT_KINDS, d.kind)}
                      </a>
                    ))}
              </Row>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Services" description={`${app.services.length} listed`} />
            <table className="mt-3 w-full text-sm">
              <tbody className="divide-y divide-border">
                {app.services.map((s, i) => (
                  <tr key={i}>
                    <td className="py-2.5 font-semibold text-foreground">{s.name}</td>
                    <td className="py-2.5 text-muted-foreground">
                      {(serviceCategoryBySlug as Record<string, { name: string } | undefined>)[
                        s.category
                      ]?.name ?? s.category}
                    </td>
                    <td className="py-2.5 text-right text-muted-foreground">{s.durationMin} min</td>
                    <td className="py-2.5 text-right font-semibold text-foreground">₹{s.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="space-y-6 xl:sticky xl:top-10 xl:self-start">
          <Card>
            <CardHeader title={open ? 'Your decision' : 'Decision'} />
            <div className="mt-4">
              {open ? (
                <ReviewPanel id={app.id} blockers={blockers} />
              ) : (
                <div className="space-y-3 text-sm">
                  <p>
                    <Badge tone={statusTone[app.status]} dot>
                      {STATUS_LABEL[app.status]}
                    </Badge>{' '}
                    <span className="text-muted-foreground">{formatDateTime(app.reviewedAt)}</span>
                  </p>
                  {app.reviewNote && (
                    <p className="rounded-xl bg-muted px-4 py-3 text-foreground">
                      “{app.reviewNote}”
                    </p>
                  )}
                  {app.status === 'CHANGES_NEEDED' && (
                    <p className="text-muted-foreground">Waiting for the owner to resubmit.</p>
                  )}
                  {meta.salon_slug && (
                    <p className="text-muted-foreground">
                      Live as{' '}
                      <span className="font-semibold text-foreground">/{meta.salon_slug}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>
          {owner && (
            <Card>
              <CardHeader title="Owner login" />
              <div className="mt-3 space-y-4 text-sm">
                <p>
                  {owner.hasPassword ? (
                    <Badge tone="success" dot>
                      Activated
                    </Badge>
                  ) : (
                    <Badge tone="warning" dot>
                      Not activated yet
                    </Badge>
                  )}{' '}
                  <span className="text-muted-foreground">
                    {owner.lastLoginAt
                      ? `Last signed in ${formatDateTime(owner.lastLoginAt)}`
                      : owner.linkValidUntil
                        ? `Link works until ${formatDateTime(owner.linkValidUntil)}`
                        : 'Their link has expired'}
                  </span>
                </p>
                <ResendLogin id={app.id} email={owner.email ?? ''} activated={owner.hasPassword} />
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Emails to the owner" />
            <div className="mt-2">
              <EmailList rows={emails} canOpen={isSuper} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Checklist" />
            <ul className="mt-3 space-y-2 text-sm text-foreground">
              {[
                'Call the owner on the verified number',
                'Shop front photo matches the name',
                'Map pin is on the shop (open Google Maps)',
                'Prices look realistic',
                'UPI ID belongs to the shop or owner',
              ].map((c) => (
                <li key={c} className="flex gap-2">
                  <Icon
                    name="CheckCircleIcon"
                    size={18}
                    className="flex-shrink-0 text-muted-foreground"
                  />
                  {c}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="History" />
            <ol className="mt-3 space-y-3 text-sm">
              {history.map((h) => (
                <li key={h.id}>
                  <p className="text-foreground">
                    <span className="font-semibold">{h.actor ?? 'Someone'}</span>{' '}
                    {h.action.replace('application.', '').replace('_', ' ')}
                  </p>
                  {h.note && <p className="text-muted-foreground">“{h.note}”</p>}
                  <p className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
