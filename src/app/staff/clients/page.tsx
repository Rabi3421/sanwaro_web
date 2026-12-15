import Link from 'next/link';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { staffClientCard, staffClients } from '@/server/staff-portal';
import { formatDateTime, timeAgo } from '@/lib/datetime';
import { cn } from '@/lib/cn';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';
import NotesEditor from './NotesEditor';

export const metadata = { title: 'Clients' };

export default async function StaffClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string }>;
}) {
  const { membership, memberships, viewer, frontDesk } = await requireStaff('/staff/clients');
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 40);
  const id = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
  const [list, card] = await Promise.all([
    staffClients(viewer, q),
    id ? staffClientCard(viewer, id) : null,
  ]);
  const href = (cid?: string) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (cid) p.set('id', cid);
    const s = p.toString();
    return s ? `/staff/clients?${s}` : '/staff/clients';
  };

  return (
    <StaffShell
      frontDesk={frontDesk}
      salonName={membership.salonName}
      who={frontDesk ? 'Front desk' : 'Clients'}
      canSwitch={memberships.length > 1}
      wide
    >
      <h1 className="font-display text-3xl font-semibold text-foreground">
        {frontDesk ? 'Clients' : 'Your clients'}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {frontDesk
          ? 'Everyone who has visited or booked. Notes are shared with the whole team.'
          : 'People you’ve served or have a booking with. Notes are shared with the whole team.'}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card padding="none" className={cn('self-start', card && 'hidden lg:block')}>
          <form className="border-b border-border p-3" action="/staff/clients">
            <label htmlFor="client-search" className="sr-only">
              Search clients
            </label>
            <input
              id="client-search"
              name="q"
              defaultValue={q}
              placeholder={frontDesk ? 'Name or number' : 'Name'}
              className="h-10 w-full rounded-full border border-border bg-background px-4 text-sm outline-none focus:border-primary"
            />
          </form>
          {list.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              {q ? 'No client matches.' : 'No clients yet.'}
            </p>
          ) : (
            <ul className="max-h-[65vh] divide-y divide-border overflow-y-auto">
              {list.map((c) => (
                <li key={c.id}>
                  <Link
                    href={href(c.id)}
                    scroll={false}
                    className={cn(
                      'flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted',
                      c.id === card?.id && 'bg-primary-soft hover:bg-primary-soft'
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        {c.name}
                        {c.hasNotes && <span title="Has notes"> 📝</span>}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {c.visits} visit{c.visits === 1 ? '' : 's'}
                        {c.lastVisit ? ` · last ${timeAgo(c.lastVisit)}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{c.phone}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {card ? (
          <Card>
            <Link
              href={href()}
              className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground lg:hidden"
            >
              <Icon name="ArrowLeftIcon" size={16} /> All clients
            </Link>
            <h2 className="font-display text-2xl font-semibold text-foreground">{card.name}</h2>
            <p className="text-sm text-muted-foreground">{card.phone ?? 'No number'}</p>
            <div className="mt-5">
              <NotesEditor customerId={card.id} initial={card.notes} />
              {card.notesUpdatedAt && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Updated {timeAgo(card.notesUpdatedAt)}
                  {card.notesBy ? ` by ${card.notesBy}` : ''}
                </p>
              )}
            </div>
            <h3 className="mt-6 text-sm font-bold text-foreground">
              Visits at {membership.salonName}
            </h3>
            {card.visits.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No visits yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {card.visits.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <span>
                      <span className="font-semibold text-foreground">{v.services || 'Visit'}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(v.date)}
                        {v.stylist ? ` · ${v.mine ? 'you' : v.stylist}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                      {v.status === 'COMPLETED'
                        ? 'Done'
                        : v.status === 'NO_SHOW'
                          ? 'No-show'
                          : 'Booked'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : (
          <Card className="hidden lg:block">
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pick a client to see their visits and notes.
            </p>
          </Card>
        )}
      </div>
    </StaffShell>
  );
}
