import { redirect } from 'next/navigation';
import CalendarView from '@/app/partner/dashboard/calendar/CalendarView';
import type { CalendarPaths } from '@/app/partner/dashboard/calendar/paths';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';

export const metadata = { title: 'Calendar' };

const DESK_PATHS: CalendarPaths = {
  calendar: '/staff/calendar',
  clientPrefix: '/staff/clients?id=',
  queue: '/staff',
  pos: '/staff/billing',
  team: null,
};

/** The front desk's calendar: book phone clients, move, check in, cancel, no-show. */
export default async function DeskCalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership, memberships, frontDesk } = await requireStaff('/staff/calendar');
  if (!frontDesk) redirect('/staff/bookings');
  return (
    <StaffShell
      frontDesk
      wide
      salonName={membership.salonName}
      who="Front desk"
      canSwitch={memberships.length > 1}
    >
      <CalendarView
        salonId={membership.salonId}
        sp={await searchParams}
        paths={DESK_PATHS}
        readOnly={false}
      />
    </StaffShell>
  );
}
