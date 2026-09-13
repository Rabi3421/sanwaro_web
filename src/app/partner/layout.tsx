import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Sanwaro Partner', template: '%s · Sanwaro Partner' },
  robots: { index: false, follow: false },
};

/**
 * Salon partner area (auth + dashboard). Deliberately has no marketing header
 * or footer. Login/register and the dashboard shell arrive in Milestone 2.
 */
export default function PartnerLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="min-h-screen bg-background text-foreground">{children}</div>;
}
