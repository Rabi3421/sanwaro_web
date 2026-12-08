'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import Toggle from '@/components/ui/Toggle';
import { Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/pay';
import { serviceCategories } from '@/data/serviceCategories';
import type { MenuService } from '@/server/menu';
import {
  addServiceAction,
  deleteServiceAction,
  setServiceActiveAction,
  updateServiceAction,
} from './actions';

const categoryName = (slug: string) => serviceCategories.find((c) => c.slug === slug)?.name ?? slug;

export default function ServiceMenu({ services }: { services: MenuService[] }) {
  const [editing, setEditing] = useState<MenuService | 'new' | null>(null);
  const [deleting, setDeleting] = useState<MenuService | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [, start] = useTransition();
  const router = useRouter();

  const active = services.filter((s) => s.active);
  const hidden = services.filter((s) => !s.active);
  const groups = [...new Set(active.map((s) => s.category))].map((c) => ({
    category: c,
    items: active.filter((s) => s.category === c),
  }));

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

  const row = (s: MenuService) => (
    <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
      <div className="min-w-[180px] flex-1">
        <p className={cn('font-bold', s.active ? 'text-foreground' : 'text-muted-foreground')}>
          {s.name}
        </p>
        <p className="text-sm text-muted-foreground">
          {s.durationMin} min
          {s.timesBilled > 0 && <> · billed {s.timesBilled}×</>}
          {!s.active && <> · {categoryName(s.category)}</>}
        </p>
      </div>
      <span className="w-20 text-right font-display text-xl font-semibold tabular-nums text-foreground">
        {inr(s.price)}
      </span>
      <Toggle
        checked={s.active}
        onChange={(on) => toggle(s, on)}
        label={`${s.name} on menu`}
        hideLabel
        size="sm"
        disabled={busyId === s.id}
      />
      <div className="flex gap-1">
        <IconButton
          label={`Edit ${s.name}`}
          icon="PencilSquareIcon"
          onClick={() => setEditing(s)}
        />
        {s.timesBilled === 0 && (
          <IconButton
            label={`Delete ${s.name}`}
            icon="TrashIcon"
            danger
            onClick={() => setDeleting(s)}
          />
        )}
      </div>
    </li>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Services</h1>
          <p className="mt-1 text-muted-foreground">
            Your menu and prices. These show on the walk-in queue, bills and your salon page.
          </p>
        </div>
        <Button icon="PlusIcon" onClick={() => setEditing('new')}>
          Add service
        </Button>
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
            icon="ScissorsIcon"
            title="No services on your menu"
            description="Add what you offer so the desk can take walk-ins and bill them."
            action={
              <Button icon="PlusIcon" onClick={() => setEditing('new')}>
                Add a service
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="mt-8 space-y-6">
          {groups.map((g) => (
            <section key={g.category}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {categoryName(g.category)} ({g.items.length})
              </h2>
              <Card padding="none" className="overflow-hidden">
                <ul className="divide-y divide-border">{g.items.map(row)}</ul>
              </Card>
            </section>
          ))}
        </div>
      )}

      {hidden.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <Icon name={showHidden ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={16} />
            Hidden from menu ({hidden.length})
          </button>
          {showHidden && (
            <Card padding="none" className="mt-3 overflow-hidden border-dashed">
              <ul className="divide-y divide-border">{hidden.map(row)}</ul>
            </Card>
          )}
        </div>
      )}

      <p className="mt-8 flex gap-2 text-sm text-muted-foreground">
        <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
        Changing a price affects new visits only. Bills already made keep what was charged. Services
        on past bills can be hidden but not deleted.
      </p>

      <ServiceForm
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        service={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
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

function ServiceForm({
  service,
  onClose,
  onSaved,
}: {
  service: MenuService | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = service && service !== 'new' ? service : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'haircuts');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [minutes, setMinutes] = useState(existing ? String(existing.durationMin) : '30');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = {
        name,
        category,
        price: price === '' ? NaN : Number(price),
        durationMin: minutes === '' ? NaN : Number(minutes),
      };
      const res = existing
        ? await updateServiceAction(existing.id, values)
        : await addServiceAction(values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return setError(res.error ?? null);
      }
      onSaved();
    });

  return (
    <Modal
      open={service !== null}
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Add service'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? 'Saving…' : existing ? 'Save' : 'Add service'}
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
          label="Service name"
          placeholder="e.g. Haircut"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
          autoFocus
        />
        <Select
          label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          error={errors.category}
        >
          {serviceCategories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Price (₹)"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
            error={errors.price}
            required
          />
          <Input
            label="Time (minutes)"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))}
            error={errors.durationMin}
            hint="Used for wait-time estimates."
            required
          />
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
