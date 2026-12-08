import React from 'react';
import type { Metadata, Viewport } from 'next';
import { DM_Sans, Fraunces } from 'next/font/google';
import '../styles/tailwind.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-sans',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: 'variable',
  variable: '--font-display',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'Sanwaro — Discover & Book Salons, Beauty and Grooming',
  description:
    'Sanwaro is an app for discovering salons, beauty studios and grooming professionals in India — choose your service and stylist, and book without calling. Coming soon.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { url: '/assets/brand/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/assets/brand/favicon-16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/assets/brand/apple-touch-icon.png', sizes: '180x180' }],
  },
  manifest: '/site.webmanifest',
  openGraph: {
    title: 'Sanwaro — Discover. Choose. Book.',
    description:
      'The Sanwaro app for salons, beauty and grooming in India. Coming soon to iOS and Android.',
    images: [
      {
        url: '/assets/brand/social-card.png',
        width: 1200,
        height: 630,
        alt: 'Sanwaro — Discover. Choose. Book.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sanwaro — Discover. Choose. Book.',
    description: 'Discover salons, beauty and grooming. Coming soon in Odisha.',
    images: ['/assets/brand/social-card.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable}`}>
      <body className={dmSans.className}>
        {children}

        {/* TECH DEBT: Rocket runtime scripts, kept temporarily — verify and remove before production (docs/TECH_DEBT.md). */}
        <script
          type="module"
          async
          src="https://static.rocket.new/rocket-web.js?_cfg=https%3A%2F%2Fsanwaro2208back.builtwithrocket.new&_be=https%3A%2F%2Fappanalytics.rocket.new&_v=0.1.20"
        />
        <script type="module" defer src="https://static.rocket.new/rocket-shot.js?v=0.0.3" />
      </body>
    </html>
  );
}
