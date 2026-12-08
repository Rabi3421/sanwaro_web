'use client';

import 'leaflet/dist/leaflet.css';
import React, { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;background:#B56F4A;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.3)"></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

const DEFAULT_CENTER: [number, number] = [20.2961, 85.8245]; // Bhubaneswar

function ClickToMove({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onChange(e.latlng.lat, e.latlng.lng) });
  return null;
}

function FlyTo({ lat, lng }: { lat: number | null; lng: number | null }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== null && lng !== null) map.setView([lat, lng], Math.max(map.getZoom(), 17));
  }, [lat, lng, map]);
  useEffect(() => {
    // Fixes grey tiles when the map mounts inside a container that was resizing.
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

export interface PinPickerProps {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}

/** Tap the map or drag the pin to mark the shop's exact location. */
export default function PinPicker({ lat, lng, onChange }: PinPickerProps) {
  const center = useMemo<[number, number]>(
    () => (lat !== null && lng !== null ? [lat, lng] : DEFAULT_CENTER),
    // Only the first render decides the initial view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const round = (n: number) => Math.round(n * 1e6) / 1e6;

  return (
    <MapContainer
      center={center}
      zoom={lat !== null ? 17 : 12}
      scrollWheelZoom={false}
      className="h-72 w-full rounded-2xl border border-border"
    >
      {/* OpenStreetMap tiles are fine for development; use a paid tile provider at launch. */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToMove onChange={(a, b) => onChange(round(a), round(b))} />
      <FlyTo lat={lat} lng={lng} />
      {lat !== null && lng !== null && (
        <Marker
          position={[lat, lng]}
          icon={pinIcon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onChange(round(p.lat), round(p.lng));
            },
          }}
        />
      )}
    </MapContainer>
  );
}
