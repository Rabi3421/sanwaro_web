import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Sanwaro Staff', template: '%s · Sanwaro Staff' },
  robots: { index: false, follow: false },
};

export default function StaffLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="min-h-screen bg-background text-foreground">{children}</div>;
}
