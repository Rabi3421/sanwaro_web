import { requireMembership } from '@/server/auth/roles';
import { listTimeOff, teamHours } from '@/server/schedule';
import { salonForBooking } from '@/server/booking';
import { istToday } from '@/lib/slots';
import ScheduleManager from './ScheduleManager';

export const metadata = { title: 'Time off & hours' };

export default async function SchedulePage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/schedule');
  const salonId = membership.salonId;
  const [rows, hours, salon] = await Promise.all([
    listTimeOff(salonId),
    teamHours(salonId),
    salonForBooking(salonId),
  ]);
  return (
    <ScheduleManager
      today={istToday()}
      readOnly={!!membership.viewOnly}
      salon={{
        opensAt: salon?.opensAt ?? '10:00',
        closesAt: salon?.closesAt ?? '20:00',
        weeklyOff: salon?.weeklyOff ?? [],
      }}
      team={hours.filter((h) => h.servesCustomers || h.customHours)}
      everyone={hours.map((h) => ({ userId: h.userId, name: h.name }))}
      rows={rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        name: r.name,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        allDay: r.allDay,
        kind: r.kind,
        note: r.note,
        status: r.status,
      }))}
    />
  );
}
