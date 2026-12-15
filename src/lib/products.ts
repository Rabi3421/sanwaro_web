/** Product and stock labels shared by the Products page, the POS and the server. */

export const PRODUCT_USES = [
  { value: 'RETAIL', label: 'Retail', hint: 'Sold to clients' },
  { value: 'PROFESSIONAL', label: 'Salon use', hint: 'Used on clients, not sold' },
  { value: 'BOTH', label: 'Both', hint: 'Sold and used in the salon' },
] as const;
export type ProductUse = (typeof PRODUCT_USES)[number]['value'];

export const PRODUCT_UNITS = [
  'pcs',
  'bottle',
  'tube',
  'jar',
  'pack',
  'box',
  'ml',
  'g',
  'kg',
  'l',
] as const;

/** What the owner can do to stock by hand. Sales and voids move stock on their own. */
export const STOCK_ACTIONS = [
  {
    value: 'RECEIVED',
    label: 'Received',
    hint: 'New stock from a supplier',
    icon: 'ArrowDownTrayIcon',
  },
  {
    value: 'USED',
    label: 'Used in salon',
    hint: 'Opened for client services',
    icon: 'ScissorsIcon',
  },
  {
    value: 'DAMAGED',
    label: 'Damaged / expired',
    hint: 'Thrown away',
    icon: 'ExclamationTriangleIcon',
  },
  {
    value: 'COUNT',
    label: 'Count',
    hint: 'Set to what is on the shelf',
    icon: 'ClipboardDocumentCheckIcon',
  },
] as const;
export type StockAction = (typeof STOCK_ACTIONS)[number]['value'];

export const MOVE_LABELS: Record<string, string> = {
  OPENING: 'Opening stock',
  RECEIVED: 'Received',
  SOLD: 'Sold',
  USED: 'Used in salon',
  DAMAGED: 'Damaged / expired',
  COUNT: 'Count corrected',
  RETURNED: 'Back from void bill',
};

/** At or below the reorder level (and the owner set one), or nothing left. */
export function stockState(stock: number, reorderLevel: number): 'out' | 'low' | 'ok' {
  if (stock <= 0) return 'out';
  if (reorderLevel > 0 && stock <= reorderLevel) return 'low';
  return 'ok';
}

/** "3 bottles", "1 bottle", "250 ml". Measures (ml, g, kg, l, pcs) don't change. */
export function qtyUnit(n: number, unit: string) {
  const countable = ['bottle', 'tube', 'jar', 'pack', 'box'];
  if (!countable.includes(unit) || n === 1) return `${n} ${unit}`;
  return `${n} ${unit === 'box' ? 'boxes' : `${unit}s`}`;
}
