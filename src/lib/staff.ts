/** Salon team: job titles and what each kind of access can open. */

export type StaffAccess = 'RECEPTION' | 'STAFF';

export const ACCESS: Record<StaffAccess, { label: string; text: string }> = {
  RECEPTION: {
    label: 'Front desk',
    text: 'The whole queue, every booking and every client, and billing.',
  },
  STAFF: {
    label: 'Own work',
    text: 'Their own customers, bookings and pay. Client numbers are hidden.',
  },
};

/** Presets: picking one fills in access and whether they take customers. */
export const JOB_TITLES: { title: string; access: StaffAccess; serves: boolean }[] = [
  { title: 'Barber', access: 'STAFF', serves: true },
  { title: 'Hair stylist', access: 'STAFF', serves: true },
  { title: 'Beautician', access: 'STAFF', serves: true },
  { title: 'Makeup artist', access: 'STAFF', serves: true },
  { title: 'Nail technician', access: 'STAFF', serves: true },
  { title: 'Spa therapist', access: 'STAFF', serves: true },
  { title: 'Massage therapist', access: 'STAFF', serves: true },
  { title: 'Trainee', access: 'STAFF', serves: true },
  { title: 'Helper', access: 'STAFF', serves: false },
  { title: 'Receptionist', access: 'RECEPTION', serves: false },
  { title: 'Manager', access: 'RECEPTION', serves: false },
];

export const OTHER_TITLE = 'Other';

export const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) && s.length <= 200;

/** "+919876543210" → "98•••••210" for people who shouldn't see client numbers. */
export const maskPhone = (p: string | null) =>
  p ? `${p.replace(/^\+91/, '').slice(0, 2)}•••••${p.slice(-3)}` : '—';
