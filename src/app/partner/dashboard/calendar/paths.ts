/** Where the calendar's links go: the owner's dashboard, or the front desk's staff pages. */
export interface CalendarPaths {
  calendar: string;
  /** Link to a client, followed by their id; null hides it. */
  clientPrefix: string | null;
  queue: string;
  pos: string;
  team: string | null;
}
export const OWNER_CALENDAR_PATHS: CalendarPaths = {
  calendar: '/partner/dashboard/calendar',
  clientPrefix: '/partner/dashboard/customers?id=',
  queue: '/partner/dashboard/queue',
  pos: '/partner/dashboard/pos',
  team: '/partner/dashboard/staff',
};
