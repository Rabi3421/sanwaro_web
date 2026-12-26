import { imageHosts } from './image-hosts.config.mjs';

/**
 * Sent with every page. The content policy covers what can't break a page (who may frame Sanwaro,
 * where forms go, plugins); limiting scripts as well is on the Phase 8 list.
 */
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: [
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self' https://api.razorpay.com",
    ].join('; '),
  },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
  // Browsers ignore this on http://localhost.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Project rules live in CLAUDE.md; don't let Next.js write its own AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  // Otherwise the development log prints what people send, passwords and login codes included.
  logging: { serverFunctions: false },
  productionBrowserSourceMaps: false,
  distDir: process.env.DIST_DIR || '.next',
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async redirects() {
    return [
      // The customer web marketplace was removed; discovery and booking live in the app.
      { source: '/explore', destination: '/download', permanent: true },
      { source: '/explore/:path*', destination: '/download', permanent: true },
      // One sign-in page for every role.
      { source: '/partner/login', destination: '/login', permanent: false },
      { source: '/admin/login', destination: '/login', permanent: false },
    ];
  },
  images: {
    remotePatterns: imageHosts,
    minimumCacheTTL: 60,
    qualities: [75, 85, 100],
  },
};
export default nextConfig;
