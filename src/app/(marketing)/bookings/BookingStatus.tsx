import Badge, { type BadgeTone } from '@/components/ui/Badge';

const MAP: Record<string, { label: string; tone: BadgeTone }> = {
  BOOKED: { label: 'Booked', tone: 'primary' },
  CONFIRMED: { label: 'Confirmed', tone: 'primary' },
  WAITING: { label: 'In the queue', tone: 'warning' },
  IN_SERVICE: { label: 'In the chair', tone: 'warning' },
  COMPLETED: { label: 'Done', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  NO_SHOW: { label: 'Missed', tone: 'danger' },
};

export default function BookingStatus({
  status,
  source,
  past,
}: {
  status: string;
  source: string;
  past?: boolean;
}) {
  // A booked time that passed without a visit being recorded.
  const s =
    past && (status === 'BOOKED' || status === 'CONFIRMED')
      ? { label: 'Time passed', tone: 'neutral' as BadgeTone }
      : status === 'CANCELLED' && source === 'WALK_IN'
        ? { label: 'Left the queue', tone: 'neutral' as BadgeTone }
        : (MAP[status] ?? { label: status, tone: 'neutral' as BadgeTone });
  return (
    <Badge tone={s.tone} dot size="sm">
      {s.label}
    </Badge>
  );
}
