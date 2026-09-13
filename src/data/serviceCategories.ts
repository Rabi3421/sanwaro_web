import type { ServiceCategory, ServiceCategorySlug } from '@/types/catalog';

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?w=1400&q=80`;

/**
 * Beauty and grooming categories customers can discover in the Sanwaro app.
 * Shared by the public /services page and the partner dashboard's service menu.
 */
export const serviceCategories: ServiceCategory[] = [
  {
    slug: 'haircuts',
    name: 'Haircuts',
    group: 'Hair',
    icon: 'ScissorsIcon',
    description: 'Everyday cuts, restyles and trims for men, women and kids.',
    longDescription:
      'Everyday trims, restyles and precision cuts for men, women and kids — with the stylist you prefer.',
    examples: ["Men's haircut", "Women's haircut", "Kids' haircut", 'Fringe trim'],
    image: {
      src: unsplash('1605497788044-5a32c7078486'),
      alt: "Barber cutting a client's hair in a warmly lit salon",
    },
  },
  {
    slug: 'hair-styling',
    name: 'Hair Styling',
    group: 'Hair',
    icon: 'SparklesIcon',
    description: 'Blow-dries, hair spa and smoothening treatments.',
    longDescription:
      'Blow-dries for a big day, deep-conditioning hair spas and smoothening treatments for hair that behaves.',
    examples: ['Blow-dry & styling', 'Hair spa', 'Keratin smoothening', 'Event hairstyles'],
    image: {
      src: unsplash('1580618672591-eb180b1a973f'),
      alt: "Stylist blow-drying a client's hair",
    },
  },
  {
    slug: 'beard-grooming',
    name: 'Beard & Grooming',
    group: 'Grooming',
    icon: 'UserIcon',
    description: 'Beard shaping, shaves and grooming for a sharp finish.',
    longDescription:
      'Clean line-ups, beard shaping, hot-towel shaves and combos that keep you sharp between visits.',
    examples: ['Beard trim & shape', 'Hot-towel shave', 'Haircut + beard combo'],
    image: {
      src: unsplash('1621605815971-fbc98d665033'),
      alt: 'Barber clippers, scissors and grooming products on a wooden counter',
    },
  },
  {
    slug: 'hair-colour',
    name: 'Hair Colour',
    group: 'Hair',
    icon: 'SwatchIcon',
    description: 'Root touch-ups, global colour, highlights and balayage.',
    longDescription:
      'From covering greys and root touch-ups to global colour, highlights and balayage by colour specialists.',
    examples: ['Root touch-up', 'Global colour', 'Balayage', "Men's colour"],
    image: {
      src: unsplash('1492106087820-71f1a00d2b11'),
      alt: 'Long, softly coloured lavender hair',
    },
  },
  {
    slug: 'facial-skin',
    name: 'Facial & Skin',
    group: 'Skin',
    icon: 'FaceSmileIcon',
    description: 'Clean-ups, facials and de-tan treatments for healthy skin.',
    longDescription:
      'Clean-ups before an event, hydrating facials and de-tan treatments for skin that feels looked after.',
    examples: ['Clean-up', 'Hydrating facial', 'De-tan'],
    image: {
      src: unsplash('1570172619644-dfd03ed5d881'),
      alt: 'Therapist applying a facial mask with a brush',
    },
  },
  {
    slug: 'nails',
    name: 'Nails',
    group: 'Nails',
    icon: 'HandRaisedIcon',
    description: 'Manicures, pedicures, extensions and nail art.',
    longDescription:
      'Classic manicures, spa pedicures, gel extensions and nail art — from quick tidy-ups to statement sets.',
    examples: ['Manicure', 'Spa pedicure', 'Gel extensions', 'Nail art'],
    image: {
      src: unsplash('1604654894610-df63bc536371'),
      alt: 'Close-up of hands with glossy, earthy-toned nail art',
    },
  },
  {
    slug: 'spa-wellness',
    name: 'Spa & Wellness',
    group: 'Wellness',
    icon: 'HeartIcon',
    description: 'Massages and relaxing therapies to unwind.',
    longDescription:
      'Head and shoulder massages, aromatherapy and body treatments designed to help you slow down.',
    examples: ['Head & shoulder massage', 'Aromatherapy', 'Body polish'],
    image: {
      src: unsplash('1544161515-4ab6ce6db874'),
      alt: 'Therapist pouring massage oil during a relaxing spa treatment',
    },
  },
  {
    slug: 'makeup',
    name: 'Makeup',
    group: 'Occasions',
    icon: 'PaintBrushIcon',
    description: 'Party, engagement and occasion makeup by professional artists.',
    longDescription:
      'Party looks, HD and engagement makeup by professional artists — for the moments you want to remember.',
    examples: ['Party makeup', 'HD makeup', 'Engagement makeup'],
    image: {
      src: unsplash('1487412947147-5cebf100ffc2'),
      alt: 'Makeup artist applying eye makeup',
    },
  },
  {
    slug: 'bridal',
    name: 'Bridal',
    group: 'Occasions',
    icon: 'StarIcon',
    description: 'Bridal and groom packages, from pre-bridal care to the big day.',
    longDescription:
      'Pre-bridal care, bridal makeup, hairstyling and draping, plus groom packages for the big day.',
    examples: ['Bridal makeup', 'Pre-bridal package', 'Draping', 'Groom package'],
    image: {
      src: unsplash('1519741497674-611481863552'),
      alt: 'Bride holding a bouquet in soft, warm light',
    },
  },
  {
    slug: 'beauty-treatments',
    name: 'Beauty Treatments',
    group: 'Beauty',
    icon: 'EyeIcon',
    description: 'Threading, waxing and quick beauty essentials.',
    longDescription:
      'Threading, waxing and quick beauty essentials that fit neatly into a lunch break.',
    examples: ['Eyebrow threading', 'Arm waxing', 'Face waxing'],
    image: {
      src: unsplash('1512290923902-8a9f81dc236c'),
      alt: 'Beauty therapist shaping eyebrows during a treatment',
    },
  },
];

export const serviceCategoryBySlug = Object.fromEntries(
  serviceCategories.map((category) => [category.slug, category])
) as Record<ServiceCategorySlug, ServiceCategory>;
