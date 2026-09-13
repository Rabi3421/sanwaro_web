import { MetadataRoute } from 'next';

/** Public marketing pages only. Add routes here as they ship; partner routes are never listed. */
const publicRoutes: { path: string; priority: number }[] = [
  { path: '', priority: 1.0 },
  { path: '/download', priority: 0.9 },
  { path: '/services', priority: 0.8 },
  { path: '/for-business', priority: 0.8 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  return publicRoutes.map(({ path, priority }) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority,
  }));
}
