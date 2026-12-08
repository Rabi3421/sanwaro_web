export const CATEGORY_LABEL: Record<string, string> = {
  BARBER: 'Barber shop',
  UNISEX_SALON: 'Unisex salon',
  BEAUTY_PARLOUR: 'Beauty parlour',
  SPA: 'Spa',
};

export const SERVES_LABEL: Record<string, string> = {
  MEN: 'Men',
  WOMEN: 'Women',
  UNISEX: 'Men & women',
};

export function km(n: number) {
  return n < 1 ? `${Math.max(100, Math.round((n * 1000) / 100) * 100)} m` : `${n.toFixed(1)} km`;
}

export function directionsUrl(lat: number | null, lng: number | null, address: string) {
  const dest = lat != null && lng != null ? `${lat},${lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

/** Link to the salon list around a place. */
export function placeHref(
  p: { label: string; lat: number; lng: number },
  extra: Record<string, string> = {}
) {
  const q = new URLSearchParams({ lat: p.lat.toFixed(5), lng: p.lng.toFixed(5), place: p.label });
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return `/salons?${q}`;
}

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function weeklyOffText(off: number[]) {
  if (off.length === 0) return 'Open every day';
  return `Closed ${off.map((d) => DAY[d]).join(' & ')}`;
}
