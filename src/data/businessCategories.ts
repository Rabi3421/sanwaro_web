import type { BusinessCategory } from '@/types/partner';

/** Options for partner registration and the business profile. */
export const businessCategories: { value: BusinessCategory; label: string }[] = [
  { value: 'unisex-salon', label: 'Unisex salon' },
  { value: 'mens-salon', label: "Men's salon / barbershop" },
  { value: 'beauty-parlour', label: 'Beauty parlour' },
  { value: 'spa-wellness', label: 'Spa & wellness centre' },
  { value: 'makeup-studio', label: 'Makeup studio' },
  { value: 'nail-studio', label: 'Nail studio' },
  { value: 'bridal-studio', label: 'Bridal studio' },
];
