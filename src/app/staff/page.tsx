import Card from '@/components/ui/Card';
import QueueBoard from '@/components/queue/QueueBoard';
import StylistQueue from '@/components/queue/StylistQueue';
import { getQueueBoard } from '@/server/queue';
import { staffBookings, staffMe, staffToday } from '@/server/staff-portal';
import { istToday } from '@/lib/slots';
import { sql } from '@/server/db';
import { inr } from '@/lib/pay';
import StaffShell from './StaffShell';
import BookingList from './BookingList';
import { requireStaff } from './guard';

export const metadata = { title: 'Today' };

export default async function StaffHome({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { user, membership, memberships, viewer, frontDesk } = await requireStaff('/staff');
  const sp = await searchParams;
  const today = istToday();
  const [board, me, bookings, stats, [rules]] = await Promise.all([
    getQueueBoard(membership.salonId),
    staffMe(viewer),
    staffBookings(viewer, today, 1),
    frontDesk ? null : staffToday(viewer, today),
    sql<
      { allowed: boolean }[]
    >`select team_can_discount as allowed from salons where id = ${membership.salonId}`,
  ]);
  const title = me?.jobTitle ?? (frontDesk ? 'Front desk' : 'Stylist');
  const first = user.name?.split(' ')[0] ?? 'there';

  return (
    <StaffShell
      frontDesk={frontDesk}
      salonName={membership.salonName}
      who={title}
      canSwitch={memberships.length > 1}
      wide={frontDesk}
    >
      {sp.welcome && (
        <p className="mb-5 rounded-2xl bg-success-soft px-5 py-4 text-sm text-success-foreground">
          <b>
            Welcome to {membership.salonName}, {first}!
          </b>{' '}
          This is your staff dashboard. Your customers for the day, your bookings, client notes and
          your pay are all here.
        </p>
      )}

      {frontDesk ? (
        <>
          <QueueBoard
            board={board}
            salonName={membership.salonName}
            canReopen
            lockPrices={!rules?.allowed}
          />
          <Card className="mt-6">
            <h2 className="font-display text-xl font-semibold text-foreground">Today’s bookings</h2>
            <BookingList rows={bookings} showStylist empty="No bookings today." />
          </Card>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-semibold text-foreground">Hi {first}</h1>
          {stats && (
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                ['Served today', String(stats.served)],
                ['Earned today', inr(stats.earned)],
                ['Still booked', String(stats.booked)],
              ].map(([k, v]) => (
                <Card key={k} padding="sm">
                  <p className="text-xs font-semibold text-muted-foreground">{k}</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-foreground">{v}</p>
                </Card>
              ))}
            </div>
          )}
          {me?.servesCustomers ? (
            <div className="mt-6">
              <StylistQueue board={board} meId={user.id} salonName={membership.salonName} />
            </div>
          ) : (
            <Card className="mt-6">
              <p className="text-sm text-muted-foreground">
                You’re not set to take customers, so you don’t have a queue. Ask the owner if that
                should change.
              </p>
            </Card>
          )}
          <Card className="mt-6">
            <h2 className="font-display text-xl font-semibold text-foreground">
              Your bookings today
            </h2>
            <BookingList rows={bookings} showStylist={false} empty="No bookings for you today." />
          </Card>
        </>
      )}
    </StaffShell>
  );
}
