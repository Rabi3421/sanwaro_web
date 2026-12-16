'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import Toggle from '@/components/ui/Toggle';
import { ACCESS, JOB_TITLES, OTHER_TITLE } from '@/lib/staff';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/datetime';
import { PAY_TYPES, payLabel, type PayType } from '@/lib/pay';
import type { StaffColorIndex } from '@/types/partner';
import {
  addStaffAction,
  removeStaffAction,
  resetPinAction,
  sendInviteAction,
  setTeamDiscountAction,
  updateStaffAction,
} from './actions';

type Role = 'RECEPTION' | 'STAFF';

export interface StaffRow {
  userId: string;
  name: string;
  phone: string;
  role: Role;
  jobTitle: string;
  email: string | null;
  servesCustomers: boolean;
  hasPassword: boolean;
  invitedAt: string | null;
  commissionPct: number;
  payType: PayType;
  monthlySalary: number;
  staffCode: string | null;
  hasPin: boolean;
  removed: boolean;
  /** Paused because Basic allows fewer people; back on Pro. */
  planPaused: boolean;
  lastLoginAt: string | null;
}

interface Credentials {
  name: string;
  phone: string;
  staffCode: string;
  pin: string;
  isNew: boolean;
  /** What happened with the login email. */
  invite?: string;
}

type InviteOutcome =
  | { status: 'SENT'; to: string; activation: boolean }
  | { status: 'NO_EMAIL' }
  | { status: 'BLOCKED'; message: string }
  | { status: 'FAILED'; to: string; message: string };

function inviteText(r: InviteOutcome): string {
  if (r.status === 'SENT')
    return r.activation
      ? `We emailed ${r.to} a link to set their password.`
      : `We emailed ${r.to} to say they’re on your team (they already have a password).`;
  if (r.status === 'NO_EMAIL') return 'No email added, so no login email was sent.';
  if (r.status === 'BLOCKED') return r.message;
  return `The email to ${r.to} didn’t go out: ${r.message}`;
}

const ROLES: { value: Role; label: string; text: string; icon: string }[] = [
  { value: 'STAFF', ...ACCESS.STAFF, icon: 'ScissorsIcon' },
  { value: 'RECEPTION', ...ACCESS.RECEPTION, icon: 'ComputerDesktopIcon' },
];

const roleLabel = (r: Role) => ACCESS[r].label;

export default function StaffManager({
  salonName,
  staff,
  teamCanDiscount,
  allowance,
  planPicker,
}: {
  /** On Basic with too many people: who keeps working (server-rendered). */
  planPicker?: React.ReactNode;
  salonName: string;
  staff: StaffRow[];
  teamCanDiscount: boolean;
  /** What the plan allows: team size and whether front desk accounts can be given. */
  allowance: { used: number; max: number; frontDesk: boolean; pro: boolean };
}) {
  const full = allowance.used >= allowance.max;
  const [canDiscount, setCanDiscount] = useState(teamCanDiscount);
  const [editing, setEditing] = useState<StaffRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<StaffRow | null>(null);
  const [creds, setCreds] = useState<Credentials | null>(null);
  const [inviting, setInviting] = useState<StaffRow | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();

  const current = staff.filter((s) => !s.removed);
  const past = staff.filter((s) => s.removed);

  const newPin = (s: StaffRow) =>
    start(async () => {
      const res = await resetPinAction(s.userId);
      if (!res.ok) return setNotice(res.error ?? 'Could not create a PIN.');
      setCreds({ name: s.name, phone: s.phone, ...res.backup, isNew: false });
      router.refresh();
    });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Team</h1>
          <p className="mt-1 text-muted-foreground">
            Add everyone at {salonName}: barbers, stylists, beauticians, reception, helpers. Each
            gets their own login by email and their own staff dashboard.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button icon="UserPlusIcon" onClick={() => setEditing('new')} disabled={full}>
            Add team member
          </Button>
          <span className="text-xs text-muted-foreground">
            {allowance.used} of {allowance.max} on {allowance.pro ? 'Pro' : 'Basic'}
            {full && (
              <>
                {' · '}
                <a href="/partner/dashboard/plan" className="font-bold text-primary-dark underline">
                  {allowance.pro ? 'Plan limit reached' : 'Upgrade for more'}
                </a>
              </>
            )}
          </span>
        </div>
      </div>
      {!allowance.frontDesk && (
        <p className="mt-4 rounded-xl bg-primary-soft px-4 py-2.5 text-sm text-primary-dark">
          On Basic you can add service staff (barbers, stylists, beauticians…). Front desk and
          manager accounts are part of Pro.{' '}
          <a href="/partner/dashboard/plan" className="font-bold underline">
            See plans
          </a>
        </p>
      )}

      {planPicker}

      {notice && (
        <p
          role="status"
          className="mt-6 rounded-xl bg-muted px-4 py-3 text-sm font-medium text-foreground"
        >
          {notice}
        </p>
      )}

      {current.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon="UserGroupIcon"
            title="No staff added yet"
            description="Add your stylists and reception. Each gets their own view, and you can see everyone’s work."
            action={
              <Button icon="UserPlusIcon" onClick={() => setEditing('new')}>
                Add your first staff member
              </Button>
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="mt-8 overflow-hidden">
          <ul className="divide-y divide-border">
            {current.map((s, i) => (
              <li key={s.userId} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="flex min-w-[220px] flex-1 items-center gap-3">
                  <Avatar name={s.name} size="md" colorIndex={((i % 6) + 1) as StaffColorIndex} />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-foreground">
                      {s.name}{' '}
                      <span className="font-normal text-muted-foreground">· {s.jobTitle}</span>
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {s.phone}
                      {s.email ? ` · ${s.email}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  <span className="flex w-40 flex-col gap-1">
                    <Badge tone={s.role === 'STAFF' ? 'primary' : 'neutral'}>
                      {roleLabel(s.role)}
                    </Badge>
                    {s.planPaused && (
                      <span
                        className="text-xs font-semibold text-warning-foreground"
                        title="Basic allows fewer people. They come back on Pro, or choose them in “Who works on Basic”."
                      >
                        Paused: not on your plan
                      </span>
                    )}
                    {!s.servesCustomers && (
                      <span className="text-xs text-muted-foreground">Doesn’t take customers</span>
                    )}
                  </span>
                  <span className="w-44 font-semibold text-foreground">{payLabel(s)}</span>
                  <span
                    className="w-24 font-mono text-xs text-muted-foreground"
                    title="Backup Staff ID"
                  >
                    {s.staffCode ?? '—'}
                  </span>
                  <span className="w-40 text-muted-foreground">
                    {s.lastLoginAt
                      ? `Active ${timeAgo(s.lastLoginAt)}`
                      : s.invitedAt
                        ? `Invited ${timeAgo(s.invitedAt)}, not signed in`
                        : 'Not signed in yet'}
                  </span>
                </div>
                <div className="flex gap-1">
                  <IconButton
                    label={`Edit ${s.name}`}
                    icon="PencilSquareIcon"
                    onClick={() => setEditing(s)}
                  />
                  <IconButton
                    label={`Send login email to ${s.name}`}
                    icon="EnvelopeIcon"
                    onClick={() => setInviting(s)}
                  />
                  <IconButton
                    label={`New PIN for ${s.name}`}
                    icon="KeyIcon"
                    onClick={() => newPin(s)}
                    disabled={pending}
                  />
                  <IconButton
                    label={`Remove ${s.name}`}
                    icon="UserMinusIcon"
                    danger
                    onClick={() => setRemoving(s)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {ROLES.map((r) => (
          <div key={r.value} className="flex gap-3 rounded-2xl bg-muted p-4">
            <Icon name={r.icon} size={20} className="mt-0.5 flex-shrink-0 text-primary" />
            <p className="text-sm text-foreground">
              <span className="font-bold">{r.label}:</span> {r.text}
            </p>
          </div>
        ))}
      </div>

      <Card className="mt-6">
        <Toggle
          checked={canDiscount}
          onChange={(on) => {
            setCanDiscount(on);
            start(async () => {
              const res = await setTeamDiscountAction(on);
              if (!res.ok) setCanDiscount(!on);
            });
          }}
          label="Team can change prices and give discounts"
          description="Off: the front desk and stylists bill at your menu prices (offers, promo codes, packages and points still apply). Only you can change a price or type a discount."
        />
      </Card>

      {past.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <Icon name={showPast ? 'ChevronDownIcon' : 'ChevronRightIcon'} size={16} />
            Past staff ({past.length})
          </button>
          {showPast && (
            <ul className="mt-3 space-y-2">
              {past.map((s) => (
                <li
                  key={s.userId}
                  className="flex items-center justify-between rounded-xl border border-dashed border-border px-4 py-3 text-sm"
                >
                  <span>
                    <span className="font-semibold text-foreground">{s.name}</span>{' '}
                    <span className="text-muted-foreground">
                      · {s.phone} · was {roleLabel(s.role)}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    History kept. Add them again to restore access.
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <StaffForm
        frontDesk={allowance.frontDesk}
        key={editing === 'new' ? 'new' : (editing?.userId ?? 'closed')}
        open={editing !== null}
        member={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onAdded={(c) => {
          setEditing(null);
          setCreds(c);
          router.refresh();
        }}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />

      <InviteDialog
        key={inviting?.userId ?? 'closed'}
        member={inviting}
        onClose={() => setInviting(null)}
        onDone={(text) => {
          setInviting(null);
          setNotice(text);
          router.refresh();
        }}
      />

      <RemoveDialog
        member={removing}
        onClose={() => setRemoving(null)}
        onDone={() => {
          setRemoving(null);
          router.refresh();
        }}
      />

      <CredentialsDialog creds={creds} salonName={salonName} onClose={() => setCreds(null)} />
    </>
  );
}

function IconButton({
  label,
  icon,
  onClick,
  danger,
  disabled,
}: {
  label: string;
  icon: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors disabled:opacity-50',
        danger
          ? 'hover:bg-danger-soft hover:text-danger-foreground'
          : 'hover:bg-muted hover:text-foreground'
      )}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/* ---------- add / edit ---------- */

function StaffForm({
  open,
  member,
  onClose,
  onAdded,
  onSaved,
  frontDesk,
}: {
  frontDesk: boolean;
  open: boolean;
  member: StaffRow | null;
  onClose: () => void;
  onAdded: (c: Credentials) => void;
  onSaved: () => void;
}) {
  const isNew = member === null;
  const [name, setName] = useState(member?.name ?? '');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>(member?.role ?? 'STAFF');
  const presetTitle = JOB_TITLES.find((t) => t.title === member?.jobTitle);
  const [titleChoice, setTitleChoice] = useState<string>(
    member ? (presetTitle ? presetTitle.title : OTHER_TITLE) : 'Barber'
  );
  const [customTitle, setCustomTitle] = useState(member && !presetTitle ? member.jobTitle : '');
  const [serves, setServes] = useState(member?.servesCustomers ?? true);
  const [email, setEmail] = useState('');
  const pickTitle = (t: string) => {
    setTitleChoice(t);
    const p = JOB_TITLES.find((x) => x.title === t);
    if (!p) return;
    setRole(p.access);
    setServes(p.serves);
    if (isNew) setPayType(p.access === 'RECEPTION' || !p.serves ? 'SALARY' : 'COMMISSION');
  };
  const [payType, setPayType] = useState<PayType>(member?.payType ?? 'COMMISSION');
  const [commission, setCommission] = useState(
    member && member.commissionPct > 0 ? String(member.commissionPct) : '30'
  );
  const [salary, setSalary] = useState(
    member && member.monthlySalary > 0 ? String(member.monthlySalary) : ''
  );
  const pickRole = (r: Role) => {
    setRole(r);
    // Reception is usually salaried; only nudge the default while adding.
    if (isNew) setPayType(r === 'RECEPTION' ? 'SALARY' : 'COMMISSION');
  };
  const rateChanged =
    !isNew &&
    (payType !== member.payType ||
      (payType !== 'SALARY' && Number(commission) !== member.commissionPct) ||
      (payType !== 'COMMISSION' && Number(salary) !== member.monthlySalary));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setErrors({});
      setError(null);
      const values = {
        name,
        role,
        jobTitle: titleChoice === OTHER_TITLE ? customTitle : titleChoice,
        servesCustomers: serves,
        payType,
        commissionPct:
          payType === 'SALARY' ? 0 : commission.trim() === '' ? NaN : Number(commission),
        monthlySalary: payType === 'COMMISSION' ? 0 : salary.trim() === '' ? NaN : Number(salary),
      };
      if (isNew) {
        const res = await addStaffAction({ ...values, phone, email });
        if (!res.ok) {
          setErrors(res.fieldErrors ?? {});
          return setError(res.error ?? null);
        }
        onAdded({
          name: res.name,
          phone: res.phone.replace(/^\+91/, '+91 '),
          ...res.backup,
          isNew: true,
          invite: inviteText(res.invite),
        });
      } else {
        const res = await updateStaffAction(member.userId, values);
        if (!res.ok) {
          setErrors(res.fieldErrors ?? {});
          return setError(res.error ?? null);
        }
        onSaved();
      }
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNew ? 'Add team member' : `Edit ${member.name}`}
      description={
        isNew
          ? 'They get their login by email (and SMS), and open their own staff dashboard.'
          : undefined
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? 'Saving…' : isNew ? 'Add & send login' : 'Save'}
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
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          required
          autoFocus
        />
        {isNew ? (
          <Input
            label="Mobile number"
            type="tel"
            inputMode="numeric"
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
            hint="This becomes their login."
            required
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Mobile: <span className="font-semibold text-foreground">{member.phone}</span> (they can
            change it from their own settings)
          </p>
        )}
        {isNew && (
          <Input
            label="Email"
            type="email"
            autoComplete="off"
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            hint="Their login ID. We email them a link to set their password."
          />
        )}
        <fieldset>
          <legend className="text-sm font-semibold text-foreground">Job title</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[...JOB_TITLES.map((t) => t.title), OTHER_TITLE].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={titleChoice === t}
                disabled={
                  !frontDesk && JOB_TITLES.find((x) => x.title === t)?.access === 'RECEPTION'
                }
                title={
                  !frontDesk && JOB_TITLES.find((x) => x.title === t)?.access === 'RECEPTION'
                    ? 'Front desk accounts are part of Pro'
                    : undefined
                }
                onClick={() => pickTitle(t)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  titleChoice === t
                    ? 'border-primary bg-primary-soft text-primary-dark'
                    : 'border-border text-foreground hover:border-primary'
                )}
              >
                {t}
                {!frontDesk && JOB_TITLES.find((x) => x.title === t)?.access === 'RECEPTION' && (
                  <span className="ml-1 text-xs text-primary-dark">· Pro</span>
                )}
              </button>
            ))}
          </div>
          {titleChoice === OTHER_TITLE && (
            <Input
              label="Their title"
              containerClassName="mt-3"
              placeholder="e.g. Hair colour expert"
              value={customTitle}
              maxLength={40}
              onChange={(e) => setCustomTitle(e.target.value)}
              error={errors.jobTitle}
            />
          )}
          {titleChoice !== OTHER_TITLE && errors.jobTitle && (
            <p className="mt-1 text-xs font-medium text-danger-foreground">{errors.jobTitle}</p>
          )}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold text-foreground">What they can open</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={role === r.value}
                disabled={!frontDesk && r.value === 'RECEPTION'}
                onClick={() => pickRole(r.value)}
                className={cn(
                  'rounded-2xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  role === r.value
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:border-primary'
                )}
              >
                <span className="flex items-center gap-2 font-bold text-foreground">
                  <Icon name={r.icon} size={18} className="text-primary" />
                  {r.label}
                  {!frontDesk && r.value === 'RECEPTION' && (
                    <span className="rounded bg-primary-soft px-1.5 text-xs text-primary-dark">
                      Pro
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">{r.text}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <Toggle
          checked={serves}
          onChange={setServes}
          label="Takes customers"
          description="Shows on the queue and can be booked online. Turn off for reception or helpers who don’t serve."
        />
        <fieldset>
          <legend className="text-sm font-semibold text-foreground">How are they paid?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {PAY_TYPES.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={payType === p.value}
                onClick={() => setPayType(p.value)}
                className={cn(
                  'rounded-2xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  payType === p.value
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:border-primary'
                )}
              >
                <span className="block text-sm font-bold text-foreground">{p.label}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{p.text}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-4">
          {payType !== 'COMMISSION' && (
            <Input
              label="Monthly salary (₹)"
              inputMode="numeric"
              placeholder="12000"
              value={salary}
              onChange={(e) => setSalary(e.target.value.replace(/\D/g, ''))}
              error={errors.monthlySalary}
              hint="Paid for the days they’re on the team."
              containerClassName="w-[220px]"
            />
          )}
          {payType !== 'SALARY' && (
            <Input
              label="Commission (%)"
              inputMode="decimal"
              value={commission}
              onChange={(e) => setCommission(e.target.value.replace(/[^\d.]/g, ''))}
              error={errors.commissionPct}
              hint="Their share of each bill they serve."
              containerClassName="w-[220px]"
            />
          )}
        </div>
        {rateChanged && (
          <p className="flex gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            <Icon name="InformationCircleIcon" size={18} className="flex-shrink-0" />
            Bills already made keep the old commission. A new salary counts from this month.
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

/* ---------- remove ---------- */

function RemoveDialog({
  member,
  onClose,
  onDone,
}: {
  member: StaffRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      open={member !== null}
      onClose={onClose}
      size="sm"
      title={`Remove ${member?.name ?? ''}?`}
      description="They lose access right away. Their past bookings, bills and earnings stay in your records."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await removeStaffAction(member!.userId);
                if (!res.ok) return setError(res.error ?? 'Could not remove.');
                onDone();
              })
            }
          >
            {pending ? 'Removing…' : 'Remove'}
          </Button>
        </div>
      }
    >
      {error && <p className="text-sm font-medium text-danger-foreground">{error}</p>}
    </Modal>
  );
}

/* ---------- one-time credentials ---------- */

function CredentialsDialog({
  creds,
  salonName,
  onClose,
}: {
  creds: Credentials | null;
  salonName: string;
  onClose: () => void;
}) {
  if (!creds) return null;
  const digits = creds.phone.replace(/\D/g, '');
  const message =
    `Hi ${creds.name.split(' ')[0]}, you're on ${salonName}'s team on Sanwaro.\n` +
    `Sign in: ${typeof window !== 'undefined' ? window.location.origin : ''}/login\n` +
    `Use your mobile number (${creds.phone}) with the SMS code.\n` +
    `Backup login: Staff ID ${creds.staffCode}, PIN ${creds.pin}`;

  return (
    <Modal
      open
      onClose={onClose}
      title={creds.isNew ? `${creds.name} is on your team` : `New PIN for ${creds.name}`}
      description="They sign in with their email and password, or their mobile number and an SMS code. This Staff ID and PIN is a backup login."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
          <Button
            href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
            icon="ChatBubbleLeftRightIcon"
          >
            Send on WhatsApp
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-muted p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Staff ID
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-foreground">{creds.staffCode}</p>
        </div>
        <div className="rounded-2xl bg-muted p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            PIN
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-[0.2em] text-foreground">
            {creds.pin}
          </p>
        </div>
      </div>
      {creds.invite && (
        <p className="mt-4 flex gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-foreground">
          <Icon name="EnvelopeIcon" size={18} className="flex-shrink-0 text-primary" />
          {creds.invite}
        </p>
      )}
      <p className="mt-4 flex gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
        <Icon name="ExclamationTriangleIcon" size={18} className="flex-shrink-0" />
        This PIN is shown only once. If it’s lost, tap the key icon to make a new one.
      </p>
    </Modal>
  );
}

/* ---------- login email ---------- */

function InviteDialog({
  member,
  onClose,
  onDone,
}: {
  member: StaffRow | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!member) return null;
  const value = email || member.email || '';
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Send ${member.name} their login`}
      description={
        member.hasPassword
          ? 'They already set a password, so they get a sign-in link.'
          : 'They get a new link to set their password. Older links stop working.'
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            icon="EnvelopeIcon"
            disabled={pending || !value}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await sendInviteAction(member.userId, value);
                if (res.status === 'SENT') return onDone(inviteText(res));
                setError(inviteText(res));
              })
            }
          >
            {pending ? 'Sending…' : 'Send email'}
          </Button>
        </div>
      }
    >
      <Input
        label="Email"
        type="email"
        value={value}
        onChange={(e) => setEmail(e.target.value)}
        hint={member.email ? 'Their login ID.' : 'This becomes their login ID.'}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-danger-foreground">
          {error}
        </p>
      )}
    </Modal>
  );
}
