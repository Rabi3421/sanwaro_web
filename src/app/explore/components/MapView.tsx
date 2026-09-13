'use client';

import React, { useState } from 'react';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import { Salon } from '../data/salons';

interface MapViewProps {
  salons: Salon[];
}

const mapPins = [
  { id: 's1', x: '28%', y: '42%', label: '₹299' },
  { id: 's2', x: '55%', y: '30%', label: '₹399' },
  { id: 's3', x: '35%', y: '58%', label: '₹249' },
  { id: 's4', x: '68%', y: '50%', label: '₹499' },
  { id: 's5', x: '45%', y: '68%', label: '₹349' },
  { id: 's6', x: '72%', y: '35%', label: '₹799' },
];

export default function MapView({ salons }: MapViewProps) {
  const [selectedId, setSelectedId] = useState<string>('s1');
  const selectedSalon = salons.find(s => s.id === selectedId) || salons[0];

  return (
    <div className="flex h-[calc(100vh-200px)] min-h-[600px] gap-0">
      {/* Left: Salon list */}
      <div className="w-full md:w-[380px] flex-shrink-0 overflow-y-auto border-r border-border bg-white">
        <div className="p-4 border-b border-border bg-background sticky top-0 z-10">
          <p className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>{salons.length} salons found</p>
          <p className="text-xs text-muted-foreground">Click a salon to see it on the map</p>
        </div>
        <div className="divide-y divide-border">
          {salons.map(salon => (
            <button
              key={salon.id}
              onClick={() => setSelectedId(salon.id)}
              className={`w-full flex gap-3 p-4 text-left transition-colors hover:bg-muted/50 ${
                selectedId === salon.id ? 'bg-primary-soft/50 border-l-2 border-l-primary' : ''
              }`}
            >
              {/* Thumbnail */}
              <div className="relative w-16 h-16 rounded-xl overflow-hidden flex-shrink-0">
                <AppImage
                  src={salon.image}
                  alt={salon.imageAlt}
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <p className="text-sm font-700 text-foreground truncate" style={{ fontWeight: 700 }}>{salon.name}</p>
                  {selectedId === salon.id && (
                    <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1 mb-1">
                  <span className="text-gold text-xs">★</span>
                  <span className="text-xs font-600 text-foreground" style={{ fontWeight: 600 }}>{salon.rating}</span>
                  <span className="text-xs text-muted-foreground">· {salon.distance}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{salon.location}</span>
                  <span className={`text-[10px] font-700 px-2 py-0.5 rounded-full ${
                    salon.isOpen ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground'
                  }`} style={{ fontWeight: 700 }}>
                    {salon.isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right: Map placeholder */}
      <div className="hidden md:flex flex-1 relative bg-[#F0EBE3] overflow-hidden">
        {/* Map background texture */}
        <div className="absolute inset-0" style={{
          backgroundImage: `
            linear-gradient(rgba(181,111,74,0.06) 1px, transparent 1px),
            linear-gradient(90deg, rgba(181,111,74,0.06) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px'
        }} />

        {/* Road lines (decorative) */}
        <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 800 600" preserveAspectRatio="none">
          <path d="M0 200 Q200 180 400 220 T800 200" stroke="#B56F4A" strokeWidth="8" fill="none" />
          <path d="M0 350 Q300 330 500 370 T800 350" stroke="#B56F4A" strokeWidth="6" fill="none" />
          <path d="M200 0 Q220 200 200 400 T220 600" stroke="#B56F4A" strokeWidth="5" fill="none" />
          <path d="M500 0 Q520 150 500 300 T520 600" stroke="#B56F4A" strokeWidth="4" fill="none" />
          {/* Blocks */}
          <rect x="60" y="80" width="100" height="80" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="250" y="60" width="120" height="90" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="560" y="100" width="90" height="70" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="80" y="260" width="80" height="60" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="300" y="280" width="140" height="60" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="600" y="250" width="100" height="80" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="100" y="430" width="110" height="70" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="380" y="420" width="90" height="80" rx="8" fill="rgba(181,111,74,0.08)" />
          <rect x="580" y="400" width="120" height="90" rx="8" fill="rgba(181,111,74,0.08)" />
        </svg>

        {/* Map label */}
        <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-xl px-3 py-2 border border-border shadow-card">
          <p className="text-xs font-700 text-foreground" style={{ fontWeight: 700 }}>Patia, Bhubaneswar</p>
          <p className="text-[10px] text-muted-foreground">Map view · {salons.length} salons</p>
        </div>

        {/* Map controls */}
        <div className="absolute top-4 right-4 flex flex-col gap-1">
          <button className="w-9 h-9 bg-white rounded-xl border border-border shadow-card flex items-center justify-center hover:bg-muted transition-colors">
            <Icon name="PlusIcon" size={16} className="text-foreground" />
          </button>
          <button className="w-9 h-9 bg-white rounded-xl border border-border shadow-card flex items-center justify-center hover:bg-muted transition-colors">
            <Icon name="MinusIcon" size={16} className="text-foreground" />
          </button>
        </div>

        {/* Salon pins */}
        {mapPins.map(pin => {
          const salon = salons.find(s => s.id === pin.id);
          if (!salon) return null;
          const isSelected = selectedId === pin.id;
          return (
            <button
              key={pin.id}
              onClick={() => setSelectedId(pin.id)}
              className="absolute transform -translate-x-1/2 -translate-y-full transition-all duration-200"
              style={{ left: pin.x, top: pin.y }}
            >
              <div className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-700 shadow-lg transition-all duration-200 ${
                isSelected
                  ? 'bg-primary text-white scale-110 shadow-primary/40'
                  : 'bg-white text-foreground border border-border hover:scale-105'
              }`} style={{ fontWeight: 700 }}>
                {pin.label}
              </div>
              <div className={`w-2 h-2 rounded-full mx-auto mt-0.5 ${isSelected ? 'bg-primary' : 'bg-foreground/30'}`} />
            </button>
          );
        })}

        {/* Selected salon card */}
        {selectedSalon && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-80 bg-white rounded-2xl border border-border shadow-card-hover overflow-hidden">
            <div className="relative h-32 overflow-hidden">
              <AppImage
                src={selectedSalon.image}
                alt={selectedSalon.imageAlt}
                fill
                sizes="320px"
                className="object-cover"
              />
              <div className={`absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-700 backdrop-blur-sm ${
                selectedSalon.isOpen ? 'bg-success-soft/90 text-success' : 'bg-white/80 text-muted-foreground'
              }`} style={{ fontWeight: 700 }}>
                <div className={`w-1.5 h-1.5 rounded-full ${selectedSalon.isOpen ? 'bg-success animate-pulse' : 'bg-muted-foreground'}`} />
                {selectedSalon.isOpen ? 'Open now' : 'Closed'}
              </div>
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>{selectedSalon.name}</h4>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className="text-gold text-xs">★</span>
                  <span className="text-xs font-700 text-foreground" style={{ fontWeight: 700 }}>{selectedSalon.rating}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3">
                <Icon name="MapPinIcon" size={12} />
                <span>{selectedSalon.location}</span>
                <span>·</span>
                <span className="font-600 text-foreground" style={{ fontWeight: 600 }}>{selectedSalon.distance}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-700 text-foreground" style={{ fontWeight: 700 }}>From ₹{selectedSalon.startingPrice}</span>
                <button className="btn-primary text-xs px-4 py-2 rounded-lg">
                  View salon
                </button>
              </div>
            </div>
          </div>
        )}

        {/* "Map preview" watermark */}
        <div className="absolute bottom-4 right-4 bg-white/70 backdrop-blur-sm rounded-lg px-2.5 py-1.5 border border-border">
          <p className="text-[10px] text-muted-foreground font-600" style={{ fontWeight: 600 }}>Map preview · Sanwaro</p>
        </div>
      </div>
    </div>
  );
}
