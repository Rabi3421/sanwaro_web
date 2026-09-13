import type { ServiceCategory, ServiceCategorySlug } from '@/types/catalog';

/**
 * Beauty and grooming categories customers can discover in the Sanwaro app.
 * Shared by the public /services page and the partner dashboard's service menu.
 */
export const serviceCategories: ServiceCategory[] = [
  {
    slug: 'haircuts',
    name: 'Haircuts',
    icon: 'ScissorsIcon',
    description: 'Everyday cuts, restyles and trims for men, women and kids.',
    examples: ["Men's haircut", "Women's haircut", "Kids' haircut", 'Fringe trim'],
  },
  {
    slug: 'hair-styling',
    name: 'Hair Styling',
    icon: 'SparklesIcon',
    description: 'Blow-dries, hair spa and smoothening treatments.',
    examples: ['Blow-dry & styling', 'Hair spa', 'Keratin smoothening', 'Event hairstyles'],
  },
  {
    slug: 'beard-grooming',
    name: 'Beard & Grooming',
    icon: 'UserIcon',
    description: 'Beard shaping, shaves and grooming for a sharp finish.',
    examples: ['Beard trim & shape', 'Hot-towel shave', 'Haircut + beard combo'],
  },
  {
    slug: 'hair-colour',
    name: 'Hair Colour',
    icon: 'SwatchIcon',
    description: 'Root touch-ups, global colour, highlights and balayage.',
    examples: ['Root touch-up', 'Global colour', 'Balayage', "Men's colour"],
  },
  {
    slug: 'facial-skin',
    name: 'Facial & Skin',
    icon: 'FaceSmileIcon',
    description: 'Clean-ups, facials and de-tan treatments for healthy skin.',
    examples: ['Clean-up', 'Hydrating facial', 'De-tan'],
  },
  {
    slug: 'nails',
    name: 'Nails',
    icon: 'HandRaisedIcon',
    description: 'Manicures, pedicures, extensions and nail art.',
    examples: ['Manicure', 'Spa pedicure', 'Gel extensions', 'Nail art'],
  },
  {
    slug: 'spa-wellness',
    name: 'Spa & Wellness',
    icon: 'HeartIcon',
    description: 'Massages and relaxing therapies to unwind.',
    examples: ['Head & shoulder massage', 'Aromatherapy', 'Body polish'],
  },
  {
    slug: 'makeup',
    name: 'Makeup',
    icon: 'PaintBrushIcon',
    description: 'Party, engagement and occasion makeup by professional artists.',
    examples: ['Party makeup', 'HD makeup', 'Engagement makeup'],
  },
  {
    slug: 'bridal',
    name: 'Bridal',
    icon: 'StarIcon',
    description: 'Bridal and groom packages, from pre-bridal care to the big day.',
    examples: ['Bridal makeup', 'Pre-bridal package', 'Groom package'],
  },
  {
    slug: 'beauty-treatments',
    name: 'Beauty Treatments',
    icon: 'EyeIcon',
    description: 'Threading, waxing and quick beauty essentials.',
    examples: ['Eyebrow threading', 'Arm waxing', 'Face waxing'],
  },
];

export const serviceCategoryBySlug = Object.fromEntries(
  serviceCategories.map((category) => [category.slug, category])
) as Record<ServiceCategorySlug, ServiceCategory>;
