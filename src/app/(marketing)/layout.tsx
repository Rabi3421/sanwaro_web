import React from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';

/** Public website chrome. Partner routes live outside this group and get their own layout. */
export default function MarketingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Header />
      {children}
      <Footer />
    </>
  );
}
