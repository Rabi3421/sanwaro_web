import { z } from 'zod';

/** Shared by the onboarding form (client) and the server, so both validate the same way. */

export const SALON_CATEGORIES = [
  { value: 'BARBER', label: 'Barber shop' },
  { value: 'UNISEX_SALON', label: 'Unisex salon' },
  { value: 'BEAUTY_PARLOUR', label: 'Beauty parlour' },
  { value: 'SPA', label: 'Spa' },
] as const;

export const GENDER_TYPES = [
  { value: 'MEN', label: 'Men' },
  { value: 'WOMEN', label: 'Women' },
  { value: 'UNISEX', label: 'Everyone' },
] as const;

export const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const PHOTO_KINDS = [
  { value: 'front', label: 'Shop front', required: true },
  { value: 'inside', label: 'Inside', required: true },
  { value: 'logo', label: 'Logo', required: false },
  { value: 'other', label: 'More photos', required: false },
] as const;

export const DOCUMENT_KINDS = [
  { value: 'shop_licence', label: 'Shop / trade licence' },
  { value: 'owner_id', label: 'Owner ID (Aadhaar / PAN)' },
  { value: 'other', label: 'Other' },
] as const;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time');
const trimmed = (min: number, max: number, msg: string) =>
  z.string().trim().min(min, msg).max(max, `Keep it under ${max} characters`);

export const ownerStep = z.object({
  ownerName: trimmed(2, 80, 'Enter your full name'),
  ownerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid email. Your login details are sent here.'),
});

export const salonStep = z
  .object({
    salonName: trimmed(2, 80, 'Enter the salon name'),
    category: z.enum(['BARBER', 'UNISEX_SALON', 'BEAUTY_PARLOUR', 'SPA'], {
      message: 'Pick a type',
    }),
    genderType: z.enum(['MEN', 'WOMEN', 'UNISEX'], { message: 'Pick who you serve' }),
    address: trimmed(5, 200, 'Enter the shop address'),
    city: trimmed(2, 60, 'Enter the city or town'),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code'),
    lat: z.number({ message: 'Drop the pin on your shop' }).min(6).max(38),
    lng: z.number({ message: 'Drop the pin on your shop' }).min(68).max(98),
    opensAt: time,
    closesAt: time,
    weeklyOff: z.array(z.number().int().min(0).max(6)).max(6),
  })
  .refine((v) => v.closesAt > v.opensAt, {
    path: ['closesAt'],
    message: 'Closing time must be after opening time',
  });

const fileRef = z.object({ id: z.string().uuid(), kind: z.string().max(30) });

export const photosStep = z.object({
  photos: z
    .array(fileRef)
    .max(12, 'Up to 12 photos')
    .refine((p) => p.length >= 3, 'Add at least 3 photos')
    .refine((p) => p.some((x) => x.kind === 'front'), 'Add a photo of the shop front')
    .refine((p) => p.some((x) => x.kind === 'inside'), 'Add a photo of the inside'),
});

export const serviceItem = z.object({
  name: trimmed(2, 60, 'Name the service'),
  category: z.string().min(1, 'Pick a category'),
  price: z.number({ message: 'Enter a price' }).int().min(0).max(100000),
  durationMin: z.number({ message: 'Enter minutes' }).int().min(5, 'At least 5 min').max(600),
});

export const servicesStep = z.object({
  services: z.array(serviceItem).min(1, 'Add at least one service').max(60),
  chairs: z.number({ message: 'How many chairs?' }).int().min(1).max(50),
  staffCount: z.number({ message: 'How many people work here?' }).int().min(1).max(100),
});

export const paymentsStep = z.object({
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/, 'Enter a UPI ID like 9876543210@ybl'),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'GSTIN looks wrong')
    .or(z.literal(''))
    .optional(),
  documents: z.array(fileRef).max(5),
});

export const STEPS = [
  { key: 'owner', title: 'You', schema: ownerStep },
  { key: 'salon', title: 'Salon', schema: salonStep },
  { key: 'photos', title: 'Photos', schema: photosStep },
  { key: 'services', title: 'Services', schema: servicesStep },
  { key: 'payments', title: 'Payments', schema: paymentsStep },
] as const;

export type StepKey = (typeof STEPS)[number]['key'];

export type ApplicationStatus =
  'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'CHANGES_NEEDED' | 'APPROVED' | 'REJECTED';

export interface Application {
  id: string;
  refCode: string;
  status: ApplicationStatus;
  phone: string;
  ownerName: string | null;
  ownerEmail: string | null;
  salonName: string | null;
  category: string | null;
  genderType: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  opensAt: string | null;
  closesAt: string | null;
  weeklyOff: number[];
  photos: { id: string; kind: string }[];
  services: { name: string; category: string; price: number; durationMin: number }[];
  chairs: number | null;
  staffCount: number | null;
  upiId: string | null;
  gstin: string | null;
  documents: { id: string; kind: string }[];
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  salonId: string | null;
  createdAt: string;
}

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In review',
  CHANGES_NEEDED: 'Changes needed',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

/** Starter services by salon type, so owners edit prices instead of typing everything. */
export const STARTER_SERVICES: Record<string, Application['services']> = {
  BARBER: [
    { name: 'Haircut', category: 'haircuts', price: 100, durationMin: 30 },
    { name: 'Shave', category: 'beard-grooming', price: 50, durationMin: 15 },
    { name: 'Beard trim', category: 'beard-grooming', price: 60, durationMin: 15 },
    { name: 'Hair colour', category: 'hair-colour', price: 300, durationMin: 45 },
  ],
  UNISEX_SALON: [
    { name: 'Haircut (men)', category: 'haircuts', price: 150, durationMin: 30 },
    { name: 'Haircut (women)', category: 'haircuts', price: 300, durationMin: 45 },
    { name: 'Facial', category: 'facial-skin', price: 600, durationMin: 60 },
    { name: 'Hair spa', category: 'spa-wellness', price: 700, durationMin: 60 },
  ],
  BEAUTY_PARLOUR: [
    { name: 'Threading', category: 'beauty-treatments', price: 40, durationMin: 10 },
    { name: 'Facial', category: 'facial-skin', price: 500, durationMin: 60 },
    { name: 'Waxing (arms)', category: 'beauty-treatments', price: 250, durationMin: 30 },
    { name: 'Party makeup', category: 'makeup', price: 1500, durationMin: 90 },
  ],
  SPA: [
    { name: 'Head massage', category: 'spa-wellness', price: 400, durationMin: 30 },
    { name: 'Full body massage', category: 'spa-wellness', price: 1500, durationMin: 60 },
  ],
};
