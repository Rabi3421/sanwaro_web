'use client';

import React, { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/datetime';
import { SEGMENTS, type SegmentKey } from '@/lib/clients';
import { FIELD_SAMPLES, costLabel, renderBody } from '@/lib/whatsapp';
import type { WaCampaign, WaTemplate } from '@/server/wa';
import Bubble from '../Bubble';
import { audienceAction, cancelCampaignAction, createCampaignAction } from '../actions';

const STATE: Record<WaCampaign['status'], { label: string; tone: string }> = {
  SCHEDULED: { label: 'Scheduled', tone: 'bg-primary-soft text-primary-dark' },
  SENDING: { label: 'Sending', tone: 'bg-warning-soft text-warning-foreground' },
  SENT: { label: 'Sent', tone: 'bg-success-soft text-success-foreground' },
  CANCELLED: { label: 'Cancelled', tone: 'bg-muted text-muted-foreground' },
};

const segLabel = (k: string) => SEGMENTS.find((s) => s.key === k)?.label ?? k;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default function CampaignsManager({
  campaigns,
  templates,
  salonName,
  openId,
  readOnly,
}: {
  campaigns: WaCampaign[];
  templates: WaTemplate[];
  salonName: string;
  openId: string | null;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<WaCampaign | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const sending = campaigns.some((c) => c.status === 'SENDING');

  // While a campaign is going out, refresh now and then to show progress.
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [sending, router]);

  const newButton = !readOnly && (
    <Button icon="PaperAirplaneIcon" onClick={() => setCreating(true)}>
      New campaign
    </Button>
  );

  return (
    <div className="mt-6">
      {notice && (
        <p
          role="status"
          className={cn(
            'mb-4 rounded-xl px-4 py-3 text-sm font-medium',
            notice.bad
              ? 'bg-danger-soft text-danger-foreground'
              : 'bg-success-soft text-success-foreground'
          )}
        >
          {notice.text}
        </p>
      )}

      {campaigns.length === 0 ? (
        <Card>
          <EmptyState
            icon="PaperAirplaneIcon"
            title="No campaigns yet"
            description={
              templates.length
                ? 'Pick a group of clients, like those you haven’t seen in a while, and send them an offer.'
                : 'First write a template and get it approved, then send it to a group of clients.'
            }
            action={
              templates.length ? (
                newButton
              ) : (
                <Button href="/partner/dashboard/whatsapp/templates" icon="PencilSquareIcon">
                  Write a template
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex justify-end">{newButton}</div>
          <div className="mt-4 flex flex-col gap-3">
            {campaigns.map((c) => {
              const s = STATE[c.status];
              return (
                <Card
                  key={c.id}
                  className={cn(
                    'flex flex-col gap-4 md:flex-row md:items-center',
                    c.id === openId && 'ring-2 ring-primary'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">{c.name}</p>
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', s.tone)}>
                        {s.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {c.template} → {segLabel(c.segment)} ·{' '}
                      {c.status === 'SCHEDULED'
                        ? `goes out ${formatDateTime(c.sendAt)}`
                        : formatDateTime(c.sendAt)}
                    </p>
                  </div>
                  {c.status !== 'SCHEDULED' && c.recipients > 0 && (
                    <dl className="grid grid-cols-4 gap-4 text-center text-sm">
                      {[
                        ['Sent', c.sent, `of ${c.recipients}`],
                        ['Delivered', c.delivered, `${pct(c.delivered, c.sent)}%`],
                        ['Read', c.read, `${pct(c.read, c.delivered)}%`],
                        ['Failed', c.failed, ''],
                      ].map(([label, n, sub]) => (
                        <div key={label as string}>
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="font-display text-lg font-semibold">{n}</dd>
                          <dd className="text-[11px] text-muted-foreground">{sub}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className="flex shrink-0 gap-2">
                    {c.status !== 'SCHEDULED' && (
                      <Link
                        href={
                          c.id === openId
                            ? '/partner/dashboard/whatsapp/campaigns'
                            : `/partner/dashboard/whatsapp/campaigns?c=${c.id}`
                        }
                        scroll={false}
                        className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-bold text-foreground hover:bg-muted"
                      >
                        {c.id === openId ? 'Hide messages' : 'Messages'}
                      </Link>
                    )}
                    {!readOnly && (c.status === 'SCHEDULED' || c.status === 'SENDING') && (
                      <Button size="sm" variant="ghost" onClick={() => setCancelling(c)}>
                        {c.status === 'SCHEDULED' ? 'Cancel' : 'Stop'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {creating && (
        <CampaignForm
          templates={templates}
          salonName={salonName}
          onClose={() => setCreating(false)}
          onDone={(text) => {
            setCreating(false);
            setNotice({ text });
            router.refresh();
          }}
        />
      )}

      <Modal
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        size="sm"
        title={cancelling?.status === 'SENDING' ? 'Stop sending?' : 'Cancel this campaign?'}
        description={
          cancelling?.status === 'SENDING'
            ? 'Messages already sent can’t be taken back; the rest won’t go out.'
            : 'Nothing has been sent yet.'
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCancelling(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await cancelCampaignAction(cancelling!.id);
                  setCancelling(null);
                  if (!res.ok) return setNotice({ text: res.error, bad: true });
                  router.refresh();
                })
              }
            >
              {cancelling?.status === 'SENDING' ? 'Stop' : 'Cancel campaign'}
            </Button>
          </div>
        }
      >
        {null}
      </Modal>
    </div>
  );
}

/** "2026-12-15T18:00" in the browser's time zone, an hour from now. */
function localInput(d: Date) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return z.toISOString().slice(0, 16);
}

function CampaignForm({
  templates,
  salonName,
  onClose,
  onDone,
}: {
  templates: WaTemplate[];
  salonName: string;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [segment, setSegment] = useState<SegmentKey>('all');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [at, setAt] = useState(() => localInput(new Date(Date.now() + 60 * 60_000)));
  const [aud, setAud] = useState<{ count: number; optedOut: number; blocked: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t = templates.find((x) => x.id === templateId);

  useEffect(() => {
    let live = true;
    setAud(null);
    audienceAction(segment).then((a) => live && setAud(a));
    return () => {
      live = false;
    };
  }, [segment]);

  const send = () =>
    start(async () => {
      setError(null);
      const res = await createCampaignAction({
        name,
        templateId,
        segment,
        sendAt: when === 'later' ? new Date(at).toISOString() : null,
      });
      if (!res.ok) return setError(res.error);
      onDone(
        res.scheduled
          ? `“${name.trim()}” is scheduled for ${res.recipients} clients.`
          : `“${name.trim()}” is going out to ${res.recipients} clients.`
      );
    });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="New campaign"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {aud && t ? `${aud.count} clients · ${costLabel(aud.count, t.category)}` : ' '}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              icon="PaperAirplaneIcon"
              disabled={pending || !t || !aud?.count || name.trim().length < 2}
              onClick={send}
            >
              {when === 'now' ? `Send to ${aud?.count ?? '…'}` : 'Schedule'}
            </Button>
          </div>
        </div>
      }
    >
      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          You need an approved template first.{' '}
          <Link
            href="/partner/dashboard/whatsapp/templates"
            className="font-bold text-primary-dark"
          >
            Write one
          </Link>
          .
        </p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_17rem]">
          <div className="flex flex-col gap-4">
            <Input
              label="Campaign name (only you see it)"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Diwali offer to regulars"
            />
            <Select
              label="Message"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
            >
              {templates.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                  {x.builtIn ? ' (ready-made)' : ''}
                </option>
              ))}
            </Select>
            <Select
              label="Send to"
              value={segment}
              onChange={(e) => setSegment(e.target.value as SegmentKey)}
              hint={
                aud
                  ? [
                      `${aud.count} client${aud.count === 1 ? '' : 's'} will get it`,
                      aud.optedOut ? `${aud.optedOut} opted out` : '',
                      aud.blocked ? `${aud.blocked} blocked` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Counting…'
              }
            >
              {SEGMENTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label} — {s.rule}
                </option>
              ))}
            </Select>
            <fieldset>
              <legend className="text-sm font-semibold text-foreground">When</legend>
              <div className="mt-1.5 flex gap-2">
                {(['now', 'later'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={when === w}
                    onClick={() => setWhen(w)}
                    className={cn(
                      'rounded-full border px-4 py-2 text-sm font-semibold',
                      when === w
                        ? 'border-primary bg-primary-soft text-primary-dark'
                        : 'border-border text-foreground hover:bg-muted'
                    )}
                  >
                    {w === 'now' ? 'Send now' : 'Pick a time'}
                  </button>
                ))}
              </div>
              {when === 'later' && (
                <Input
                  containerClassName="mt-3"
                  label="Send at"
                  type="datetime-local"
                  value={at}
                  min={localInput(new Date())}
                  onChange={(e) => setAt(e.target.value)}
                  hint="Clients reply best between 10 am and 7 pm."
                />
              )}
            </fieldset>
            {error && (
              <p role="alert" className="text-sm font-medium text-danger-foreground">
                {error}
              </p>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold text-foreground">What they’ll see</p>
            {t && (
              <Bubble
                text={renderBody(t.body, { ...FIELD_SAMPLES, salon_name: salonName })}
                footer={t.footer}
              />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
