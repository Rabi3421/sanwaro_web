'use client';

import type React from 'react';
import dynamic from 'next/dynamic';
import type NearbyMapType from './NearbyMap';

const NearbyMap = dynamic(() => import('./NearbyMap'), {
  ssr: false,
  loading: () => <div className="h-[560px] w-full animate-pulse rounded-2xl bg-muted" />,
});

export default function MapView(props: React.ComponentProps<typeof NearbyMapType>) {
  return <NearbyMap {...props} />;
}
