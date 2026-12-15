'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import {
  MOVE_LABELS,
  PRODUCT_UNITS,
  PRODUCT_USES,
  STOCK_ACTIONS,
  qtyUnit,
  stockState,
  type ProductUse,
  type StockAction,
} from '@/lib/products';
import type { Product, StockMove } from '@/server/products';
import {
  addProductAction,
  deleteProductAction,
  moveStockAction,
  setProductActiveAction,
  updateProductAction,
} from './actions';

type StockFilter = 'all' | 'low' | 'out';
const productUseLabel = (u: string) => PRODUCT_USES.find((x) => x.value === u)?.label ?? u;

export default function ProductsManager({
  products,
  readOnly,
}: {
  products: Product[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [stockOf, setStockOf] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [use, setUse] = useState<'' | ProductUse>('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [showHidden, setShowHidden] = useState(false);
  const [, start] = useTransition();

  const active = products.filter((p) => p.active);
  const hidden = products.filter((p) => !p.active);
  const low = active.filter((p) => stockState(p.stock, p.reorderLevel) === 'low');
  const out = active.filter((p) => stockState(p.stock, p.reorderLevel) === 'out');
  const withCost = active.filter((p) => p.cost !== null);
  const valueAtCost = withCost.reduce((a, p) => a + p.cost! * p.stock, 0);
  const valueAtPrice = active.reduce((a, p) => a + p.price * p.stock, 0);
  const categories = useMemo(
    () =>
      [...new Set(products.map((p) => p.category).filter((c): c is string => !!c))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [products]
  );

  // Keep the open stock drawer showing fresh numbers after a refresh.
  const stockProduct = stockOf ? (products.find((p) => p.id === stockOf.id) ?? stockOf) : null;

  const term = q.trim().toLowerCase();
  const shown = active.filter((p) => {
    const st = stockState(p.stock, p.reorderLevel);
    return (
      (!term ||
        p.name.toLowerCase().includes(term) ||
        (p.brand ?? '').toLowerCase().includes(term) ||
        (p.sku ?? '').toLowerCase().includes(term)) &&
      (!category || p.category === category) &&
      (!use || p.use === use) &&
      (stockFilter === 'all' || (stockFilter === 'low' ? st !== 'ok' : st === 'out'))
    );
  });
  const filtered = !!(term || category || use || stockFilter !== 'all');

  const toggle = (p: Product, on: boolean) => {
    setNotice(null);
    start(async () => {
      const res = await setProductActiveAction(p.id, on);
      if (!res.ok) return setNotice(res.error ?? 'Could not change this product.');
      router.refresh();
    });
  };

  const tiles: {
    key: StockFilter | 'value';
    label: string;
    value: string;
    note: string;
    tone: string;
  }[] = [
    {
      key: 'all',
      label: 'Products',
      value: active.length.toLocaleString('en-IN'),
      note: `${active.filter((p) => p.use !== 'PROFESSIONAL').length} for sale · ${active.filter((p) => p.use !== 'RETAIL').length} salon use`,
      tone: 'text-primary-dark',
    },
    {
      key: 'low',
      label: 'Low stock',
      value: (low.length + out.length).toLocaleString('en-IN'),
      note: 'at or below the reorder level',
      tone: 'text-warning-foreground',
    },
    {
      key: 'out',
      label: 'Out of stock',
      value: out.length.toLocaleString('en-IN'),
      note: 'nothing left on the shelf',
      tone: 'text-danger-foreground',
    },
    {
      key: 'value',
      label: 'Stock value',
      value: withCost.length ? inr(valueAtCost) : inr(valueAtPrice),
      note: withCost.length
        ? `at cost · ${inr(valueAtPrice)} at selling price`
        : 'at selling price (add costs to see cost value)',
      tone: 'text-foreground',
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="ShoppingBagIcon" size={22} />
            </span>
            Products
          </h1>
          <p className="mt-1 text-muted-foreground">
            What you sell and what you use on clients, with stock that updates as you sell.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active.length > 0 && (
            <a
              href="/partner/dashboard/products/export"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-bold text-foreground transition-colors hover:bg-muted"
            >
              <Icon name="ArrowDownTrayIcon" size={16} /> Export CSV
            </a>
          )}
          {!readOnly && (
            <Button icon="PlusIcon" onClick={() => setEditing('new')}>
              Add product
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {notice}
        </p>
      )}

      {active.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon="ShoppingBagIcon"
            title="No products yet"
            description="Add the products you sell (shampoo, serum, wax) and the ones you use on clients. The POS takes stock off as you sell, and you'll see what to reorder."
            action={
              !readOnly && (
                <Button icon="PlusIcon" onClick={() => setEditing('new')}>
                  Add your first product
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tiles.map((t) => {
              const clickable = t.key !== 'value';
              const on = clickable && stockFilter === t.key;
              const body = (
                <>
                  <p className="text-sm font-semibold text-muted-foreground">{t.label}</p>
                  <p
                    className={cn('mt-1 font-display text-3xl font-semibold tabular-nums', t.tone)}
                  >
                    {t.value}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t.note}</p>
                </>
              );
              return clickable ? (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStockFilter(t.key as StockFilter)}
                  aria-pressed={on}
                  className={cn(
                    'rounded-2xl border bg-card p-5 text-left transition-colors',
                    on
                      ? 'border-primary ring-2 ring-primary-soft'
                      : 'border-border hover:border-primary'
                  )}
                >
                  {body}
                </button>
              ) : (
                <div key={t.key} className="rounded-2xl border border-border bg-card p-5">
                  {body}
                </div>
              );
            })}
          </div>

          {low.length + out.length > 0 && stockFilter === 'all' && (
            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning-soft px-5 py-4">
              <Icon
                name="ExclamationTriangleIcon"
                size={22}
                className="flex-shrink-0 text-warning-foreground"
              />
              <p className="flex-1 text-sm font-semibold text-warning-foreground">
                {low.length + out.length === 1
                  ? '1 product is'
                  : `${low.length + out.length} products are`}{' '}
                at or below the reorder level
                {out.length > 0 && ` (${out.length} out of stock)`}.
              </p>
              <button
                type="button"
                onClick={() => setStockFilter('low')}
                className="text-sm font-bold text-warning-foreground underline-offset-2 hover:underline"
              >
                Show them
              </button>
              <a
                href="/partner/dashboard/products/export?view=reorder"
                className="inline-flex items-center gap-1.5 rounded-full bg-card px-4 py-2 text-sm font-bold text-foreground hover:bg-muted"
              >
                <Icon name="ArrowDownTrayIcon" size={14} /> Reorder list
              </a>
            </div>
          )}

          <div className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-[1.6fr,1fr,1fr,1fr] md:items-end md:p-5">
            <Input
              label="Search"
              icon="MagnifyingGlassIcon"
              placeholder="Name, brand or SKU"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-11"
            />
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-11"
            >
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select
              label="Type"
              value={use}
              onChange={(e) => setUse(e.target.value as '' | ProductUse)}
              className="h-11"
            >
              <option value="">All</option>
              {PRODUCT_USES.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </Select>
            <Select
              label="Stock"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              className="h-11"
            >
              <option value="all">All</option>
              <option value="low">Low or out</option>
              <option value="out">Out of stock</option>
            </Select>
          </div>

          <Card padding="none" className="mt-4 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-5 py-3">Product</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3 text-right">Price</th>
                    <th className="px-3 py-3 text-right">In stock</th>
                    <th className="px-3 py-3 text-right">Sold (30 days)</th>
                    <th className="px-5 py-3 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shown.map((p) => (
                    <ProductRow
                      key={p.id}
                      p={p}
                      readOnly={readOnly}
                      onStock={() => setStockOf(p)}
                      onEdit={() => setEditing(p)}
                      onHide={() => toggle(p, false)}
                      onDelete={() => setDeleting(p)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {shown.length === 0 && (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                No product matches.{' '}
                {filtered && (
                  <button
                    type="button"
                    className="font-semibold text-primary hover:underline"
                    onClick={() => {
                      setQ('');
                      setCategory('');
                      setUse('');
                      setStockFilter('all');
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </Card>
        </>
      )}

      {hidden.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <Icon name={showHidden ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={16} />
            Hidden products ({hidden.length})
          </button>
          {showHidden && (
            <Card padding="none" className="mt-3 overflow-hidden border-dashed">
              <ul className="divide-y divide-border">
                {hidden.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                    <div className="min-w-[180px] flex-1">
                      <p className="font-semibold text-muted-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[p.brand, p.sku].filter(Boolean).join(' · ') || productUseLabel(p.use)}
                      </p>
                    </div>
                    {!readOnly && (
                      <Button size="sm" variant="secondary" onClick={() => toggle(p, true)}>
                        Show again
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
        <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
        Stock goes down when you sell a product at the POS and comes back if the bill is voided. Use
        “Stock” on a product to add a delivery, record what the salon used, or correct the count.
      </p>

      <ProductForm
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        product={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />

      <StockDrawer
        key={stockOf?.id ?? 'closed'}
        product={stockProduct}
        readOnly={readOnly}
        onClose={() => setStockOf(null)}
        onMoved={() => router.refresh()}
      />

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Delete ${deleting?.name ?? ''}?`}
        description="It has never been sold, so it can be removed with its stock history."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                start(async () => {
                  const res = await deleteProductAction(deleting!.id);
                  setDeleting(null);
                  if (!res.ok) return setNotice(res.error ?? 'Could not delete.');
                  router.refresh();
                })
              }
            >
              Delete
            </Button>
          </div>
        }
      />
    </>
  );
}

function ProductRow({
  p,
  readOnly,
  onStock,
  onEdit,
  onHide,
  onDelete,
}: {
  p: Product;
  readOnly: boolean;
  onStock: () => void;
  onEdit: () => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  const st = stockState(p.stock, p.reorderLevel);
  const off = p.mrp && p.mrp > p.price ? Math.round(((p.mrp - p.price) * 100) / p.mrp) : 0;
  return (
    <tr className="align-middle">
      <td className="px-5 py-3">
        <p className="font-semibold text-foreground">{p.name}</p>
        <p className="text-xs text-muted-foreground">
          {[p.brand, p.sku && `SKU ${p.sku}`].filter(Boolean).join(' · ') || '—'}
        </p>
      </td>
      <td className="px-3 py-3 text-muted-foreground">{p.category ?? '—'}</td>
      <td className="px-3 py-3">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-semibold',
            p.use === 'PROFESSIONAL'
              ? 'bg-muted text-neutral-foreground'
              : 'bg-primary-soft text-primary-dark'
          )}
        >
          {productUseLabel(p.use)}
        </span>
      </td>
      <td className="px-3 py-3 text-right tabular-nums">
        <span className="font-bold text-foreground">{inr(p.price)}</span>
        {off > 0 && (
          <span className="block text-xs text-muted-foreground">
            <s>{inr(p.mrp!)}</s> <span className="text-success-foreground">{off}% off</span>
          </span>
        )}
      </td>
      <td className="px-3 py-3 text-right">
        <span
          className={cn(
            'font-bold tabular-nums',
            st === 'out'
              ? 'text-danger-foreground'
              : st === 'low'
                ? 'text-warning-foreground'
                : 'text-foreground'
          )}
        >
          {p.stock.toLocaleString('en-IN')}
        </span>{' '}
        <span className="text-xs text-muted-foreground">{p.unit}</span>
        {st !== 'ok' && (
          <span
            className={cn(
              'ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase',
              st === 'out'
                ? 'bg-danger-soft text-danger-foreground'
                : 'bg-warning-soft text-warning-foreground'
            )}
          >
            {st === 'out' ? 'Out' : 'Low'}
          </span>
        )}
        {p.reorderLevel > 0 && (
          <span className="block text-xs text-muted-foreground">reorder at {p.reorderLevel}</span>
        )}
      </td>
      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
        {p.use === 'PROFESSIONAL' ? '—' : p.sold30}
      </td>
      <td className="px-5 py-3">
        <div className="flex items-center justify-end gap-1">
          <Button size="sm" variant="secondary" icon="ArrowsUpDownIcon" onClick={onStock}>
            Stock
          </Button>
          {!readOnly && (
            <>
              <IconButton label={`Edit ${p.name}`} icon="PencilSquareIcon" onClick={onEdit} />
              {p.everSold ? (
                <IconButton label={`Hide ${p.name}`} icon="EyeSlashIcon" onClick={onHide} />
              ) : (
                <IconButton label={`Delete ${p.name}`} icon="TrashIcon" danger onClick={onDelete} />
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function IconButton({
  label,
  icon,
  onClick,
  danger,
}: {
  label: string;
  icon: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors',
        danger
          ? 'hover:bg-danger-soft hover:text-danger-foreground'
          : 'hover:bg-muted hover:text-foreground'
      )}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

const digits = (v: string, max = 6) => v.replace(/\D/g, '').slice(0, max);
const numOrNull = (v: string) => (v === '' ? null : Number(v));

function ProductForm({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: Product | 'new' | null;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = product && product !== 'new' ? product : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [sku, setSku] = useState(existing?.sku ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [use, setUse] = useState<ProductUse>(existing?.use ?? 'RETAIL');
  const [unit, setUnit] = useState(existing?.unit ?? 'pcs');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [mrp, setMrp] = useState(existing?.mrp != null ? String(existing.mrp) : '');
  const [cost, setCost] = useState(existing?.cost != null ? String(existing.cost) : '');
  const [reorder, setReorder] = useState(existing ? String(existing.reorderLevel) : '');
  const [opening, setOpening] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // A salon-use product isn't sold, so its selling price can be left at 0.
  const priceNeeded = use !== 'PROFESSIONAL';
  const margin =
    price !== '' && cost !== '' && Number(price) > 0
      ? Math.round(((Number(price) - Number(cost)) * 100) / Number(price))
      : null;

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = {
        name,
        brand,
        sku,
        category,
        use,
        unit,
        price: price === '' ? (priceNeeded ? NaN : 0) : Number(price),
        mrp: numOrNull(mrp),
        cost: numOrNull(cost),
        reorderLevel: reorder === '' ? 0 : Number(reorder),
        openingStock: opening === '' ? 0 : Number(opening),
      };
      const res = existing
        ? await updateProductAction(existing.id, values)
        : await addProductAction(values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? (res.fieldErrors ? null : 'Could not save.'));
      }
      onSaved();
    });

  return (
    <Modal
      open={product !== null}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : 'Add product'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? 'Saving…' : existing ? 'Save' : 'Add product'}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Input
          label="Product name"
          placeholder="e.g. Argan oil hair serum 100 ml"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
          autoFocus
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Brand"
            placeholder="e.g. L’Oréal"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            error={errors.brand}
          />
          <Input
            label="SKU / barcode"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            error={errors.sku}
          />
          <Input
            label="Category"
            placeholder="e.g. Hair care"
            list="product-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            error={errors.category}
          />
          <datalist id="product-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-foreground">Type</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PRODUCT_USES.map((u) => (
              <button
                key={u.value}
                type="button"
                onClick={() => setUse(u.value)}
                aria-pressed={use === u.value}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left transition-colors',
                  use === u.value
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:border-primary'
                )}
              >
                <span className="block text-sm font-bold text-foreground">{u.label}</span>
                <span className="block text-xs text-muted-foreground">{u.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Selling price (₹)"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(digits(e.target.value))}
            error={errors.price}
            hint={priceNeeded ? 'What the client pays' : 'Not sold, can stay empty'}
            required={priceNeeded}
          />
          <Input
            label="MRP (₹)"
            inputMode="numeric"
            value={mrp}
            onChange={(e) => setMrp(digits(e.target.value))}
            error={errors.mrp}
            hint="Shown struck through"
          />
          <Input
            label="Cost (₹)"
            inputMode="numeric"
            value={cost}
            onChange={(e) => setCost(digits(e.target.value))}
            error={errors.cost}
            hint={margin !== null ? `Margin ${margin}%` : 'What you pay; private'}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            error={errors.unit}
          >
            {PRODUCT_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
          <Input
            label="Reorder level"
            inputMode="numeric"
            placeholder="0"
            value={reorder}
            onChange={(e) => setReorder(digits(e.target.value))}
            error={errors.reorderLevel}
            hint="Warn me at or below this"
          />
          {existing ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-foreground">In stock</span>
              <p className="flex h-12 items-center rounded-xl bg-muted px-4 text-sm tabular-nums text-muted-foreground">
                {existing.stock} {existing.unit}
              </p>
              <span className="text-xs text-muted-foreground">Change it with “Stock”</span>
            </div>
          ) : (
            <Input
              label="Opening stock"
              inputMode="numeric"
              placeholder="0"
              value={opening}
              onChange={(e) => setOpening(digits(e.target.value))}
              error={errors.openingStock}
              hint="How many you have now"
            />
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
          >
            {error}
          </p>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

const QTY_LABEL: Record<StockAction, string> = {
  RECEIVED: 'How many arrived?',
  USED: 'How many were used?',
  DAMAGED: 'How many were thrown away?',
  COUNT: 'How many are on the shelf now?',
};

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));

function StockDrawer({
  product,
  readOnly,
  onClose,
  onMoved,
}: {
  product: Product | null;
  readOnly: boolean;
  onClose: () => void;
  onMoved: () => void;
}) {
  const sellable = product?.use !== 'PROFESSIONAL';
  const actions = STOCK_ACTIONS.filter((a) => a.value !== 'USED' || product?.use !== 'RETAIL');
  const [action, setAction] = useState<StockAction>('RECEIVED');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [moves, setMoves] = useState<StockMove[] | null>(null);
  const [pending, start] = useTransition();

  const id = product?.id;
  const stock = product?.stock ?? 0;
  useEffect(() => {
    if (!id) return;
    let live = true;
    fetch(`/partner/dashboard/products/moves?id=${id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((m: StockMove[]) => live && setMoves(m))
      .catch(() => live && setMoves([]));
    return () => {
      live = false;
    };
  }, [id, stock]);

  if (!product) return null;
  const n = qty === '' ? null : Number(qty);
  const after =
    n === null ? null : action === 'RECEIVED' ? stock + n : action === 'COUNT' ? n : stock - n;

  const submit = () =>
    start(async () => {
      setError(null);
      setSaved(null);
      const res = await moveStockAction({
        productId: product.id,
        action,
        qty: n ?? NaN,
        note,
      });
      if (!res.ok) return setError(res.error);
      setSaved(`Saved. ${qtyUnit(res.stock, product.unit)} in stock now.`);
      setQty('');
      setNote('');
      onMoved();
    });

  const st = stockState(stock, product.reorderLevel);
  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      title={product.name}
      description={
        [product.brand, product.sku && `SKU ${product.sku}`].filter(Boolean).join(' · ') ||
        undefined
      }
    >
      <div className="flex items-end justify-between gap-4 rounded-2xl bg-muted/60 p-5">
        <div>
          <p className="text-sm font-semibold text-muted-foreground">In stock</p>
          <p
            className={cn(
              'font-display text-4xl font-semibold tabular-nums',
              st === 'out'
                ? 'text-danger-foreground'
                : st === 'low'
                  ? 'text-warning-foreground'
                  : 'text-foreground'
            )}
          >
            {stock}{' '}
            <span className="font-sans text-base text-muted-foreground">{product.unit}</span>
          </p>
        </div>
        <div className="text-right text-sm text-muted-foreground">
          {product.reorderLevel > 0 ? (
            <p>Reorder at {product.reorderLevel}</p>
          ) : (
            <p>No reorder level</p>
          )}
          {sellable && <p>Sold in 30 days: {product.sold30}</p>}
        </div>
      </div>

      {!readOnly && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            {actions.map((a) => (
              <button
                key={a.value}
                type="button"
                onClick={() => {
                  setAction(a.value);
                  setError(null);
                  setSaved(null);
                }}
                aria-pressed={action === a.value}
                className={cn(
                  'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                  action === a.value
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:border-primary'
                )}
              >
                <Icon name={a.icon} size={18} className="mt-0.5 flex-shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-bold text-foreground">{a.label}</span>
                  <span className="block text-xs text-muted-foreground">{a.hint}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-[160px,1fr]">
            <Input
              label={QTY_LABEL[action]}
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(digits(e.target.value))}
              autoFocus
            />
            <Input
              label="Note"
              placeholder={action === 'RECEIVED' ? 'Supplier or invoice no.' : 'Optional'}
              value={note}
              maxLength={120}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {after !== null && (
            <p
              className={cn(
                'text-sm',
                after < 0 ? 'font-semibold text-danger-foreground' : 'text-muted-foreground'
              )}
            >
              {after < 0
                ? `That's more than the ${stock} in stock. Use “Count” if the shelf has a different number.`
                : `Stock will be ${qtyUnit(after, product.unit)}.`}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
            >
              {error}
            </p>
          )}
          {saved && (
            <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground">
              {saved}
            </p>
          )}
          <Button type="submit" disabled={pending || qty === '' || (after ?? 0) < 0} fullWidth>
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </form>
      )}

      <h3 className="mt-8 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        History
      </h3>
      {moves === null ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
      ) : moves.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No stock changes yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
          {moves.map((m) => (
            <li key={m.id} className="flex items-start gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">
                  {MOVE_LABELS[m.reason] ?? m.reason}
                  {m.billNo !== null && (
                    <>
                      {' · '}
                      {m.receiptCode ? (
                        <a
                          href={`/r/${m.receiptCode}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline"
                        >
                          Bill #{m.billNo}
                        </a>
                      ) : (
                        `Bill #${m.billNo}`
                      )}
                    </>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {when(m.at)}
                  {m.byName && ` · ${m.byName}`}
                  {m.note && ` · ${m.note}`}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p
                  className={cn(
                    'font-bold',
                    m.change > 0 ? 'text-success-foreground' : 'text-danger-foreground'
                  )}
                >
                  {m.change > 0 ? `+${m.change}` : m.change}
                </p>
                <p className="text-xs text-muted-foreground">→ {m.stockAfter}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
