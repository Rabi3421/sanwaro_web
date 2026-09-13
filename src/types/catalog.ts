export type ServiceCategorySlug =
  | 'haircuts'
  | 'hair-styling'
  | 'beard-grooming'
  | 'hair-colour'
  | 'facial-skin'
  | 'nails'
  | 'spa-wellness'
  | 'makeup'
  | 'bridal'
  | 'beauty-treatments';

export interface ServiceCategory {
  slug: ServiceCategorySlug;
  name: string;
  /** One-line summary used on cards and in the partner dashboard. */
  description: string;
  /** Typical services customers will find in the app. */
  examples: string[];
  /** Heroicons outline icon name, rendered through AppIcon. */
  icon: string;
}
