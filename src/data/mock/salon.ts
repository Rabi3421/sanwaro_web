import type { ProfileChecklistItem, Salon } from '@/types/partner';

/** Fictional salon used across the partner dashboard. */
export const mockSalon: Salon = {
  id: 'salon-aarna',
  name: 'Aarna Salon & Studio',
  tagline: 'Hair, skin and bridal studio',
  description:
    'A calm, contemporary unisex studio for haircuts, colour, skin care and bridal styling. Our team focuses on unhurried appointments and honest, upfront pricing.',
  category: 'unisex-salon',
  status: 'live',
  owner: {
    name: 'Priya Rath',
    firstName: 'Priya',
    email: 'priya.rath@example.com',
    phone: '+91 98765 40012',
  },
  contact: { phone: '+91 98765 40010', email: 'hello.aarna@example.com' },
  address: {
    line1: 'Plot 214, Ground Floor',
    area: 'Saheed Nagar',
    city: 'Bhubaneswar',
    state: 'Odisha',
    pincode: '751007',
  },
  location: { lat: 20.2893, lng: 85.8466 },
  openingHours: [
    { day: 'mon', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'tue', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'wed', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'thu', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'fri', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'sat', isOpen: true, open: '10:00', close: '20:30' },
    { day: 'sun', isOpen: true, open: '10:00', close: '19:00' },
  ],
  bookingMode: 'instant',
  policies: {
    cancellationWindowHours: 3,
    lateArrivalGraceMin: 15,
    notes: [
      'Free cancellation up to 3 hours before your appointment.',
      'Please arrive 5 minutes early. Appointments may be shortened after a 15-minute delay.',
      'Bridal bookings are confirmed after a consultation call.',
    ],
  },
  coverImage: {
    src: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png',
    alt: 'Warm-lit salon interior with styling chairs and mirrors',
  },
  gallery: [
    {
      src: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f3dc9054-1782809993954.png',
      alt: 'Styling floor with chairs and mirrors',
    },
    {
      src: 'https://images.unsplash.com/photo-1616604602676-9b36b3c46c18',
      alt: 'Stylist applying highlights to a client',
    },
    {
      src: 'https://img.rocket.new/generatedImages/rocket_gen_img_1f4b93a63-1774475924125.png',
      alt: 'Bright, airy salon area with natural light',
    },
    {
      src: 'https://img.rocket.new/generatedImages/rocket_gen_img_1a10ac698-1772791433982.png',
      alt: 'Colour studio with moody lighting',
    },
  ],
  recommendedPhotoCount: 8,
};

export const mockProfileChecklist: ProfileChecklistItem[] = [
  { id: 'basics', label: 'Business name, category and description', done: true },
  { id: 'address', label: 'Address and map location', done: true },
  { id: 'hours', label: 'Opening hours', done: true },
  { id: 'services', label: 'Services and prices', done: true },
  { id: 'policies', label: 'Booking and cancellation policy', done: true },
  { id: 'photos', label: 'At least 8 salon photos', done: false, hint: '4 of 8 added' },
  {
    id: 'staff-photos',
    label: 'Profile photos for your team',
    done: false,
    hint: 'Customers are more likely to book a stylist with a photo',
  },
];
