'use client';

import React, { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import Toggle from '@/components/ui/Toggle';
import { Input, Select } from '@/components/ui/Field';
import { useUploader } from '@/components/partner/SalonFields';
import { uploadUrl } from '@/components/partner/upload';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { serviceCategories } from '@/data/serviceCategories';
import type { Menu, MenuCategory, MenuService } from '@/server/menu';
import {
  addCategoryAction,
  addServiceAction,
  deleteCategoryAction,
  deleteServiceAction,
  moveCategoryAction,
  setServiceActiveAction,
  updateCategoryAction,
  updateServiceAction,
} from './actions';

/** '' = all services, 'none' = services without a category, else a category id. */
type Selected = string;
type View = 'grid' | 'list';

const typeInfo = (slug: string) => serviceCategories.find((c) => c.slug === slug);
const offPct = (price: number, mrp: number | null) =>
  mrp && mrp > price ? Math.round(((mrp - price) * 100) / mrp) : 0;

function commissionText(s: MenuService) {
  if (s.commissionFlat !== null) return `${inr(s.commissionFlat)} per service`;
  if (s.commissionPct !== null) return `${s.commissionPct}% commission`;
  return null;
}

export default function ServiceCatalog({ menu, readOnly }: { menu: Menu; readOnly: boolean }) {
  const router = useRouter();
  const { categories, services } = menu;
  const [selected, setSelected] = useState<Selected>('');
  const [view, setView] = useState<View>('grid');
  const [q, setQ] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [editingService, setEditingService] = useState<MenuService | 'new' | null>(null);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | 'new' | null>(null);
  const [deleting, setDeleting] = useState<MenuService | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, start] = useTransition();

  const roots = categories.filter((c) => !c.parentId);
  const kidsOf = (id: string) => categories.filter((c) => c.parentId === id);
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  /** The category and its sub-categories. */
  const familyOf = (id: string) => new Set([id, ...kidsOf(id).map((k) => k.id)]);
  const countIn = (id: string) => {
    const fam = familyOf(id);
    return services.filter((s) => s.active && s.categoryId && fam.has(s.categoryId)).length;
  };
  const orphans = services.filter((s) => !s.categoryId || !byId.has(s.categoryId));
  const label = (c: MenuCategory) =>
    c.parentId ? `${byId.get(c.parentId)?.name ?? ''} › ${c.name}` : c.name;

  const current = selected && selected !== 'none' ? byId.get(selected) : undefined;
  const term = q.trim().toLowerCase();
  const inScope = services.filter((s) => {
    if (selected === 'none') return !s.categoryId || !byId.has(s.categoryId);
    if (current) return !!s.categoryId && familyOf(current.id).has(s.categoryId);
    return true;
  });
  const matching = inScope.filter((s) => !term || s.name.toLowerCase().includes(term));
  const shown = matching.filter((s) => s.active || showHidden);
  const hiddenCount = matching.filter((s) => !s.active).length;
  const activeCount = services.filter((s) => s.active).length;

  const toggle = (s: MenuService, on: boolean) => {
    setBusyId(s.id);
    setNotice(null);
    start(async () => {
      const res = await setServiceActiveAction(s.id, on);
      setBusyId(null);
      if (!res.ok) return setNotice(res.error ?? 'Could not change this service.');
      router.refresh();
    });
  };

  const move = (c: MenuCategory, dir: 'up' | 'down') =>
    start(async () => {
      const res = await moveCategoryAction(c.id, dir);
      if (!res.ok) return setNotice(res.error ?? 'Could not move.');
      router.refresh();
    });

  const treeItem = (c: MenuCategory, depth: number) => {
    const on = selected === c.id;
    const sibs = c.parentId ? kidsOf(c.parentId) : roots;
    const idx = sibs.indexOf(c);
    return (
      <li key={c.id}>
        <div
          className={cn(
            'group flex items-center gap-2 rounded-xl pr-1 transition-colors',
            on ? 'bg-primary-soft' : 'hover:bg-muted'
          )}
        >
          <button
            type="button"
            onClick={() => setSelected(c.id)}
            aria-current={on ? 'true' : undefined}
            className={cn(
              'flex min-w-0 flex-1 items-center gap-2.5 py-2 text-left',
              depth ? 'pl-9' : 'pl-2'
            )}
          >
            <CategoryThumb category={c} size={depth ? 28 : 36} />
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-sm',
                on ? 'font-bold text-primary-dark' : 'font-semibold text-foreground'
              )}
            >
              {c.name}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">{countIn(c.id)}</span>
          </button>
          {!readOnly && on && (
            <span className="flex">
              <TinyButton
                label={`Move ${c.name} up`}
                icon="ChevronUpIcon"
                disabled={idx <= 0}
                onClick={() => move(c, 'up')}
              />
              <TinyButton
                label={`Move ${c.name} down`}
                icon="ChevronDownIcon"
                disabled={idx === sibs.length - 1}
                onClick={() => move(c, 'down')}
              />
            </span>
          )}
        </div>
        {depth === 0 && kidsOf(c.id).length > 0 && (
          <ul className="mt-0.5 space-y-0.5">{kidsOf(c.id).map((k) => treeItem(k, 1))}</ul>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-display text-3xl font-semibold text-foreground">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Icon name="ScissorsIcon" size={22} />
            </span>
            Services
            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 font-sans text-sm font-bold text-primary-dark">
              {activeCount}
            </span>
          </h1>
          <p className="mt-1 text-muted-foreground">
            Your menu, prices and photos. These show at the POS, on the queue and on your salon
            page.
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon="FolderPlusIcon"
              onClick={() => setEditingCategory('new')}
            >
              Add category
            </Button>
            <Button icon="PlusIcon" onClick={() => setEditingService('new')}>
              Add service
            </Button>
          </div>
        )}
      </div>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
        >
          {notice}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[280px,minmax(0,1fr)]">
        {/* Category tree */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card padding="none" className="p-3">
            <p className="px-2 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Categories
            </p>
            <ul className="space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => setSelected('')}
                  aria-current={selected === '' ? 'true' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl py-2 pl-2 pr-3 text-left text-sm transition-colors',
                    selected === ''
                      ? 'bg-primary-soft font-bold text-primary-dark'
                      : 'font-semibold text-foreground hover:bg-muted'
                  )}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon name="Squares2X2Icon" size={18} />
                  </span>
                  <span className="flex-1">All services</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{activeCount}</span>
                </button>
              </li>
              {roots.map((c) => treeItem(c, 0))}
              {orphans.length > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => setSelected('none')}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-xl py-2 pl-2 pr-3 text-left text-sm',
                      selected === 'none'
                        ? 'bg-warning-soft font-bold text-warning-foreground'
                        : 'font-semibold text-warning-foreground hover:bg-muted'
                    )}
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-soft">
                      <Icon name="QuestionMarkCircleIcon" size={18} />
                    </span>
                    <span className="flex-1">Not in a category</span>
                    <span className="text-xs tabular-nums">{orphans.length}</span>
                  </button>
                </li>
              )}
            </ul>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setEditingCategory('new')}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary"
              >
                <Icon name="PlusIcon" size={16} /> New category
              </button>
            )}
          </Card>
        </aside>

        {/* Services */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {current ? (
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <CategoryThumb category={current} size={48} />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold text-foreground">{label(current)}</h2>
                  <p className="text-sm text-muted-foreground">
                    Shows in the app under {typeInfo(current.type)?.name ?? current.type}
                  </p>
                </div>
                {!readOnly && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="PencilSquareIcon"
                    onClick={() => setEditingCategory(current)}
                  >
                    Edit
                  </Button>
                )}
              </div>
            ) : (
              <h2 className="flex-1 text-xl font-bold text-foreground">
                {selected === 'none' ? 'Not in a category' : 'All services'}
              </h2>
            )}
            <div className="relative w-full sm:w-64">
              <Icon
                name="MagnifyingGlassIcon"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search services"
                aria-label="Search services"
                className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
              />
            </div>
            <div
              className="flex rounded-xl border border-border bg-card p-1"
              role="group"
              aria-label="View"
            >
              {(
                [
                  ['grid', 'Squares2X2Icon', 'Grid'],
                  ['list', 'ListBulletIcon', 'List'],
                ] as const
              ).map(([v, icon, name]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  aria-label={`${name} view`}
                  title={`${name} view`}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-lg transition-colors',
                    view === v
                      ? 'bg-primary-soft text-primary-dark'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon name={icon} size={18} />
                </button>
              ))}
            </div>
          </div>

          {selected === 'none' && (
            <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
              Edit these services and pick a category so they sit in the right place on your menu.
            </p>
          )}

          {shown.length === 0 ? (
            <Card className="mt-5">
              <EmptyState
                icon="ScissorsIcon"
                title={term ? 'No service matches' : 'No services here yet'}
                description={
                  term
                    ? 'Try another name.'
                    : 'Add what you offer so the desk can take walk-ins and bill them.'
                }
                action={
                  !readOnly &&
                  !term && (
                    <Button icon="PlusIcon" onClick={() => setEditingService('new')}>
                      Add a service
                    </Button>
                  )
                }
              />
            </Card>
          ) : view === 'grid' ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {shown.map((s) => (
                <ServiceCard
                  key={s.id}
                  s={s}
                  categoryLabel={
                    !current && s.categoryId && byId.get(s.categoryId)
                      ? label(byId.get(s.categoryId)!)
                      : null
                  }
                  readOnly={readOnly}
                  busy={busyId === s.id}
                  onToggle={(on) => toggle(s, on)}
                  onEdit={() => setEditingService(s)}
                  onDelete={() => setDeleting(s)}
                />
              ))}
            </div>
          ) : (
            <Card padding="none" className="mt-5 overflow-hidden">
              <ul className="divide-y divide-border">
                {shown.map((s) => (
                  <ServiceRow
                    key={s.id}
                    s={s}
                    categoryLabel={
                      !current && s.categoryId && byId.get(s.categoryId)
                        ? label(byId.get(s.categoryId)!)
                        : null
                    }
                    readOnly={readOnly}
                    busy={busyId === s.id}
                    onToggle={(on) => toggle(s, on)}
                    onEdit={() => setEditingService(s)}
                    onDelete={() => setDeleting(s)}
                  />
                ))}
              </ul>
            </Card>
          )}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              className="mt-5 flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <Icon name={showHidden ? 'EyeSlashIcon' : 'EyeIcon'} size={16} />
              {showHidden ? 'Hide' : 'Show'} hidden services ({hiddenCount})
            </button>
          )}

          <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
            <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />A new price or
            commission applies to new bills; bills already made keep theirs. Commission is only paid
            to stylists on commission pay; a service’s own commission replaces their usual %.
          </p>
        </section>
      </div>

      <ServiceForm
        key={editingService === 'new' ? `new-${selected}` : (editingService?.id ?? 'closed')}
        service={editingService}
        categories={categories}
        defaultCategoryId={current?.id ?? roots[0]?.id ?? ''}
        label={label}
        onClose={() => setEditingService(null)}
        onSaved={() => {
          setEditingService(null);
          router.refresh();
        }}
        onAddCategory={() => {
          setEditingService(null);
          setEditingCategory('new');
        }}
      />

      <CategoryForm
        key={editingCategory === 'new' ? 'new' : (editingCategory?.id ?? 'closed')}
        category={editingCategory}
        roots={roots}
        hasKids={
          editingCategory && editingCategory !== 'new'
            ? kidsOf(editingCategory.id).length > 0
            : false
        }
        onClose={() => setEditingCategory(null)}
        onSaved={(id) => {
          setEditingCategory(null);
          if (id) setSelected(id);
          router.refresh();
        }}
        onDeleted={() => {
          setEditingCategory(null);
          setSelected('');
          router.refresh();
        }}
      />

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Delete ${deleting?.name ?? ''}?`}
        description="It has never been billed, so it can be removed completely."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                start(async () => {
                  const res = await deleteServiceAction(deleting!.id);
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

// ---- pieces ----------------------------------------------------------------------------

function CategoryThumb({ category, size }: { category: MenuCategory; size: number }) {
  const info = typeInfo(category.type);
  return category.photoId ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={uploadUrl(category.photoId)}
      alt=""
      width={size}
      height={size}
      className="flex-shrink-0 rounded-lg object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="flex flex-shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
      style={{ width: size, height: size }}
    >
      <Icon name={info?.icon ?? 'ScissorsIcon'} size={Math.round(size / 2)} />
    </span>
  );
}

function TinyButton({
  label,
  icon,
  onClick,
  disabled,
}: {
  label: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-7 w-7 items-center justify-center rounded-md text-primary-dark hover:bg-card disabled:opacity-30"
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

interface ServiceViewProps {
  s: MenuService;
  categoryLabel: string | null;
  readOnly: boolean;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function ServiceActions({ s, readOnly, busy, onToggle, onEdit, onDelete }: ServiceViewProps) {
  if (readOnly) return null;
  return (
    <div className="flex items-center gap-1">
      <Toggle
        checked={s.active}
        onChange={onToggle}
        label={`${s.name} on menu`}
        hideLabel
        size="sm"
        disabled={busy}
      />
      <IconButton label={`Edit ${s.name}`} icon="PencilSquareIcon" onClick={onEdit} />
      {s.timesBilled === 0 && (
        <IconButton label={`Delete ${s.name}`} icon="TrashIcon" danger onClick={onDelete} />
      )}
    </div>
  );
}

function Price({ s }: { s: MenuService }) {
  const off = offPct(s.price, s.mrp);
  return (
    <span className="tabular-nums">
      <span className="font-display text-xl font-semibold text-foreground">{inr(s.price)}</span>
      {off > 0 && (
        <span className="ml-1.5 text-sm text-muted-foreground">
          <s>{inr(s.mrp!)}</s>
        </span>
      )}
    </span>
  );
}

function ServiceCard(props: ServiceViewProps) {
  const { s, categoryLabel } = props;
  const off = offPct(s.price, s.mrp);
  const commission = commissionText(s);
  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-card',
        s.active ? 'border-border' : 'border-dashed border-border opacity-60'
      )}
    >
      <div className="relative aspect-[16/10] bg-muted">
        {s.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={uploadUrl(s.photoId)} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Icon name={typeInfo(s.category)?.icon ?? 'ScissorsIcon'} size={36} />
          </div>
        )}
        {off > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-success px-2.5 py-0.5 text-xs font-bold text-white">
            {off}% off
          </span>
        )}
        {!s.active && (
          <span className="absolute right-3 top-3 rounded-full bg-card px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
            Hidden
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="font-bold leading-snug text-foreground">{s.name}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {s.durationMin} min
          {categoryLabel && <> · {categoryLabel}</>}
          {s.timesBilled > 0 && <> · billed {s.timesBilled}×</>}
        </p>
        {commission && (
          <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-warning-foreground">
            <Icon name="BanknotesIcon" size={12} /> {commission}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <Price s={s} />
          <ServiceActions {...props} />
        </div>
      </div>
    </article>
  );
}

function ServiceRow(props: ServiceViewProps) {
  const { s, categoryLabel } = props;
  const commission = commissionText(s);
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3',
        !s.active && 'opacity-60'
      )}
    >
      {s.photoId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={uploadUrl(s.photoId)}
          alt=""
          className="h-12 w-12 flex-shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon name={typeInfo(s.category)?.icon ?? 'ScissorsIcon'} size={20} />
        </span>
      )}
      <div className="min-w-[180px] flex-1">
        <p className="font-bold text-foreground">
          {s.name}
          {!s.active && (
            <span className="ml-2 text-xs font-semibold text-muted-foreground">Hidden</span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">
          {s.durationMin} min
          {categoryLabel && <> · {categoryLabel}</>}
          {commission && <> · {commission}</>}
          {s.timesBilled > 0 && <> · billed {s.timesBilled}×</>}
        </p>
      </div>
      <Price s={s} />
      <ServiceActions {...props} />
    </li>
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

/** One photo: pick, preview, replace or remove. Uploads straight away. */
function PhotoPicker({
  photoId,
  onChange,
  onBusy,
  error,
  label,
  shape = 'wide',
}: {
  photoId: string | null;
  onChange: (id: string | null) => void;
  onBusy: (busy: boolean) => void;
  error?: string;
  label: string;
  shape?: 'wide' | 'square';
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, error: uploadError, upload } = useUploader();
  const pick = async (files: FileList | null) => {
    onBusy(true);
    await upload(files, (id) => onChange(id));
    onBusy(false);
    if (input.current) input.current.value = '';
  };
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-foreground">{label}</p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={cn(
            'relative flex flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted text-muted-foreground transition-colors hover:border-primary hover:text-primary',
            shape === 'wide' ? 'h-24 w-36' : 'h-20 w-20'
          )}
          aria-label={photoId ? 'Change photo' : 'Add photo'}
        >
          {photoId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={uploadUrl(photoId)} alt="" className="h-full w-full object-cover" />
          ) : (
            <Icon
              name={busy > 0 ? 'ArrowPathIcon' : 'PhotoIcon'}
              size={26}
              className={cn(busy > 0 && 'animate-spin')}
            />
          )}
        </button>
        <div className="space-y-1 text-sm">
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="font-semibold text-primary hover:underline"
            disabled={busy > 0}
          >
            {busy > 0 ? 'Uploading…' : photoId ? 'Change photo' : 'Add photo'}
          </button>
          {photoId && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="block font-semibold text-muted-foreground hover:text-danger-foreground"
            >
              Remove
            </button>
          )}
          <p className="text-xs text-muted-foreground">JPG, PNG or WebP. Shrunk before upload.</p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => void pick(e.target.files)}
        />
      </div>
      {(uploadError || error) && (
        <p className="mt-1.5 text-xs font-medium text-danger-foreground">{uploadError ?? error}</p>
      )}
    </div>
  );
}

const digits = (v: string, max = 6) => v.replace(/\D/g, '').slice(0, max);

function ServiceForm({
  service,
  categories,
  defaultCategoryId,
  label,
  onClose,
  onSaved,
  onAddCategory,
}: {
  service: MenuService | 'new' | null;
  categories: MenuCategory[];
  defaultCategoryId: string;
  label: (c: MenuCategory) => string;
  onClose: () => void;
  onSaved: () => void;
  onAddCategory: () => void;
}) {
  const existing = service && service !== 'new' ? service : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? defaultCategoryId);
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [mrp, setMrp] = useState(existing?.mrp != null ? String(existing.mrp) : '');
  const [minutes, setMinutes] = useState(existing ? String(existing.durationMin) : '30');
  const [photoId, setPhotoId] = useState<string | null>(existing?.photoId ?? null);
  const [kind, setKind] = useState<'STAFF' | 'PCT' | 'FLAT'>(
    existing?.commissionFlat != null ? 'FLAT' : existing?.commissionPct != null ? 'PCT' : 'STAFF'
  );
  const [commission, setCommission] = useState(
    existing?.commissionFlat != null
      ? String(existing.commissionFlat)
      : existing?.commissionPct != null
        ? String(existing.commissionPct)
        : ''
  );
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Tree order: each top category followed by its sub-categories.
  const ordered = categories
    .filter((c) => !c.parentId)
    .flatMap((r) => [r, ...categories.filter((c) => c.parentId === r.id)]);
  const p = Number(price) || 0;
  const example =
    kind === 'FLAT' && commission !== ''
      ? `A stylist earns ${inr(Math.min(Number(commission), p))} each time.`
      : kind === 'PCT' && commission !== '' && p > 0
        ? `A stylist earns about ${inr(Math.round((p * Number(commission)) / 100))} on ${inr(p)}.`
        : kind === 'STAFF'
          ? 'Each stylist earns their own % from Team.'
          : null;

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = {
        name,
        categoryId: categoryId || undefined,
        price: price === '' ? NaN : Number(price),
        mrp: mrp === '' ? null : Number(mrp),
        durationMin: minutes === '' ? NaN : Number(minutes),
        photoId,
        commission:
          kind === 'STAFF'
            ? { kind }
            : { kind, value: commission === '' ? NaN : Number(commission) },
      };
      const res = existing
        ? await updateServiceAction(existing.id, values)
        : await addServiceAction(values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? (res.fieldErrors ? null : 'Could not save.'));
      }
      onSaved();
    });

  return (
    <Modal
      open={service !== null}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : 'Add service'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || uploading}>
            {pending ? 'Saving…' : uploading ? 'Uploading…' : existing ? 'Save' : 'Add service'}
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
        <PhotoPicker
          label="Photo"
          photoId={photoId}
          onChange={setPhotoId}
          onBusy={setUploading}
          error={errors.photoId}
        />
        <Input
          label="Service name"
          placeholder="e.g. Haircut & beard combo"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
          autoFocus
        />
        {ordered.length === 0 ? (
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
            Make a category first.{' '}
            <button type="button" onClick={onAddCategory} className="font-bold underline">
              Add category
            </button>
          </p>
        ) : (
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            error={errors.categoryId}
            required
          >
            {!categoryId && <option value="">Pick a category</option>}
            {ordered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentId ? `   ${label(c)}` : c.name}
              </option>
            ))}
          </Select>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Price (₹)"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(digits(e.target.value))}
            error={errors.price}
            required
          />
          <Input
            label="MRP (₹)"
            inputMode="numeric"
            value={mrp}
            onChange={(e) => setMrp(digits(e.target.value))}
            error={errors.mrp}
            hint={
              mrp && p && Number(mrp) > p
                ? `Shows ${offPct(p, Number(mrp))}% off`
                : 'Optional, shown struck through'
            }
          />
          <Input
            label="Time (minutes)"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(digits(e.target.value, 3))}
            error={errors.durationMin}
            hint="For wait times"
            required
          />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-foreground">
            Stylist commission
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['STAFF', 'Stylist’s usual %', 'Set per person in Team'],
                ['PCT', 'Own %', 'Same % for everyone'],
                ['FLAT', 'Flat ₹', 'Fixed amount per service'],
              ] as const
            ).map(([k, title, hint]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                aria-pressed={kind === k}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left transition-colors',
                  kind === k
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:border-primary'
                )}
              >
                <span className="block text-sm font-bold text-foreground">{title}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </button>
            ))}
          </div>
          {kind !== 'STAFF' && (
            <div className="mt-3 max-w-[200px]">
              <Input
                label={kind === 'PCT' ? 'Commission (%)' : 'Commission (₹)'}
                inputMode={kind === 'PCT' ? 'decimal' : 'numeric'}
                value={commission}
                onChange={(e) =>
                  setCommission(
                    kind === 'PCT'
                      ? e.target.value.replace(/[^\d.]/g, '').slice(0, 5)
                      : digits(e.target.value)
                  )
                }
                error={errors['commission.value']}
              />
            </div>
          )}
          {example && <p className="mt-2 text-xs text-muted-foreground">{example}</p>}
        </fieldset>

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

function CategoryForm({
  category,
  roots,
  hasKids,
  onClose,
  onSaved,
  onDeleted,
}: {
  category: MenuCategory | 'new' | null;
  roots: MenuCategory[];
  hasKids: boolean;
  onClose: () => void;
  onSaved: (id?: string) => void;
  onDeleted: () => void;
}) {
  const existing = category && category !== 'new' ? category : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [parentId, setParentId] = useState<string>(existing?.parentId ?? '');
  const [type, setType] = useState(existing?.type ?? '');
  const [photoId, setPhotoId] = useState<string | null>(existing?.photoId ?? null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const parents = roots.filter((r) => r.id !== existing?.id);

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = { name, parentId: parentId || null, type, photoId };
      const res = existing
        ? await updateCategoryAction(existing.id, values)
        : await addCategoryAction(values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? (res.fieldErrors ? null : 'Could not save.'));
      }
      onSaved(res.id);
    });

  const remove = () =>
    start(async () => {
      const res = await deleteCategoryAction(existing!.id);
      if (!res.ok) {
        setConfirmDelete(false);
        return setError(res.error ?? 'Could not delete.');
      }
      onDeleted();
    });

  return (
    <Modal
      open={category !== null}
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Add category'}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {existing ? (
            confirmDelete ? (
              <Button variant="danger" size="sm" onClick={remove} disabled={pending}>
                Yes, delete
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                icon="TrashIcon"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending || uploading}>
              {pending ? 'Saving…' : existing ? 'Save' : 'Add category'}
            </Button>
          </div>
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
        <PhotoPicker
          label="Photo"
          shape="square"
          photoId={photoId}
          onChange={setPhotoId}
          onBusy={setUploading}
          error={errors.photoId}
        />
        <Input
          label="Category name"
          placeholder="e.g. Hair spa"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
          autoFocus
        />
        <Select
          label="Sits under"
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          error={errors.parentId}
          disabled={hasKids}
          hint={hasKids ? 'It has sub-categories, so it stays on top.' : undefined}
        >
          <option value="">Nothing (top category)</option>
          {parents.map((r) => (
            <option key={r.id} value={r.id}>
              Sub-category of {r.name}
            </option>
          ))}
        </Select>
        {!parentId && (
          <Select
            label="Shows in the Sanwaro app under"
            value={type}
            onChange={(e) => setType(e.target.value)}
            error={errors.type}
            hint="Customers searching this type find your services."
            required
          >
            {!type && <option value="">Pick one</option>}
            {serviceCategories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
        {confirmDelete && (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-foreground">
            Delete this category? Only an empty category can be deleted.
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
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
