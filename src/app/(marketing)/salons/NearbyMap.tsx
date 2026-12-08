'use client';

import 'leaflet/dist/leaflet.css';
import React, { useEffect } from 'react';
import L from 'leaflet';
import Link from 'next/link';
import { MapContainer, Marker, Popup, TileLayer, Circle, useMap } from 'react-leaflet';

export interface MapSalon {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  km: number;
  fromPrice: number | null;
  href: string;
}

const pin = (active: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${active ? '#B56F4A' : '#8a8178'};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.3)"></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -26],
  });
const you = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.2)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function Fit({ center, salons }: { center: [number, number]; salons: MapSalon[] }) {
  const map = useMap();
  useEffect(() => {
    const pts = [center, ...salons.map((s) => [s.lat, s.lng] as [number, number])];
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 14 });
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, center, salons]);
  return null;
}

/** Salons near the chosen place, with the 50 km search circle. */
export default function NearbyMap({
  center,
  salons,
  radiusKm,
}: {
  center: [number, number];
  salons: (MapSalon & { bookable: boolean })[];
  radiusKm: number;
}) {
  return (
    <MapContainer
      center={center}
      zoom={11}
      scrollWheelZoom={false}
      className="h-[560px] w-full rounded-2xl border border-border"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Circle
        center={center}
        radius={radiusKm * 1000}
        pathOptions={{ color: '#B56F4A', weight: 1, fillOpacity: 0.04 }}
      />
      <Marker position={center} icon={you} />
      {salons.map((s) => (
        <Marker key={s.slug} position={[s.lat, s.lng]} icon={pin(s.bookable)}>
          <Popup>
            <strong>{s.name}</strong>
            <br />
            {s.km.toFixed(1)} km{s.fromPrice != null ? ` · from ₹${s.fromPrice}` : ''}
            <br />
            <Link href={s.href}>{s.bookable ? 'Book a time →' : 'See salon →'}</Link>
          </Popup>
        </Marker>
      ))}
      <Fit center={center} salons={salons} />
    </MapContainer>
  );
}
