export const siteConfig = {
  name: 'Sanwaro',
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  description:
    'Discover and book trusted salons, beauty studios and grooming professionals through the Sanwaro app.',
  company: { name: 'RNP Tech Solutions', href: '/about#rnp-tech' },
  copyrightYear: 2026,
  /** Neutral pre-launch wording until the launch area is confirmed. */
  launchStatus: 'Launching soon in Odisha',
};

/*
 * PLACEHOLDERS — replace with real details before launch.
 * Emails use the reserved `.example` domain so they can never reach a real inbox.
 */
export const contactDetails = {
  isPlaceholder: true,
  supportEmail: 'support@sanwaro.example',
  partnershipsEmail: 'partners@sanwaro.example',
  businessEmail: 'business@sanwaro.example',
  phone: '+91 00000 00000',
};

export const socialLinks = [
  { label: 'Instagram', href: '#', isPlaceholder: true },
  { label: 'X (Twitter)', href: '#', isPlaceholder: true },
  { label: 'LinkedIn', href: '#', isPlaceholder: true },
] as const;

/** Store listings don't exist yet — badges point to the /download page. */
export const appStoreLinks = {
  isPlaceholder: true,
  appStore: { label: 'App Store', eyebrow: 'Download on the', href: '/download' },
  googlePlay: { label: 'Google Play', eyebrow: 'Get it on', href: '/download' },
};
