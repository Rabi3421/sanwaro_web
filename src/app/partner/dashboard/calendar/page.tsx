import { requireMembership } from '@/server/auth/roles';
import { OWNER_CALENDAR_PATHS } from './paths';
import CalendarView from './CalendarView';

export const metadata = { title: 'Calendar' };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/calendar');
  return (
    <CalendarView
      salonId={membership.salonId}
      sp={await searchParams}
      paths={OWNER_CALENDAR_PATHS}
      readOnly={!!membership.viewOnly}
    />
  );
}
