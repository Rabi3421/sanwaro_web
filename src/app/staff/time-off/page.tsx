import Card, { CardHeader } from '@/components/ui/Card';
import { listTimeOff, teamHours } from '@/server/schedule';
import { salonForBooking } from '@/server/booking';
import { istToday } from '@/lib/slots';
import { WEEKDAYS, WEEK_ORDER, hhmmLabel } from '@/lib/schedule';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';
import MyTimeOff from './MyTimeOff';

export const metadata = { title: 'Time off' };

export default async function StaffTimeOffPage() {
  const { membership, memberships, viewer, frontDesk } = await requireStaff('/staff/time-off');
  const [rows, [me], salon] = await Promise.all([
    listTimeOff(viewer.salonId, { userId: viewer.userId, history: true }),
    teamHours(viewer.salonId, viewer.userId),
    salonForBooking(viewer.salonId),
  ]);
  const now = Date.now();
  return (
    <StaffShell
      frontDesk={frontDesk}
      wide
      salonName={membership.salonName}
      who="Time off"
      canSwitch={memberships.length > 1}
    >
      <h1 className="font-display text-3xl font-semibold text-foreground">Time off & hours</h1>
      <Card className="mt-6">
        <CardHeader
          title="Your working hours"
          description={
            me?.customHours
              ? 'Set by the owner. You can be booked only in these hours.'
              : 'You work whenever the salon is open.'
          }
        />
        <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-7">
          {WEEK_ORDER.map((wd) => {
            const own = me?.days.find((d) => d.weekday === wd);
            const salonOff = salon?.weeklyOff.includes(wd);
            const text = me?.customHours
              ? own
                ? `${hhmmLabel(own.start)} – ${hhmmLabel(own.end)}`
                : 'Off'
              : salonOff || !salon
                ? 'Closed'
                : `${hhmmLabel(salon.opensAt)} – ${hhmmLabel(salon.closesAt)}`;
            return (
              <li key={wd} className="rounded-xl bg-muted px-3 py-2">
                <p className="text-xs font-semibold text-muted-foreground">{WEEKDAYS[wd]}</p>
                <p className="font-semibold text-foreground">{text}</p>
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="mt-6">
        <MyTimeOff
          today={istToday()}
          rows={rows.map((r) => ({
            id: r.id,
            startsAt: r.startsAt.toISOString(),
            endsAt: r.endsAt.toISOString(),
            allDay: r.allDay,
            kind: r.kind,
            note: r.note,
            status: r.status,
            decisionNote: r.decisionNote,
            decidedBy: r.decidedBy,
            ended: r.endsAt.getTime() <= now,
          }))}
        />
      </div>
    </StaffShell>
  );
}
