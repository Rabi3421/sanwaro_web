'use client';

import React, { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/datetime';
import {
  CAMPAIGN_FIELDS,
  FIELD_SAMPLES,
  TEMPLATE_STATUS,
  bodyProblem,
  renderBody,
  type WaCategory,
} from '@/lib/whatsapp';
import type { WaTemplate } from '@/server/wa';
import Bubble from '../Bubble';
import { deleteTemplateAction, saveTemplateAction, submitTemplateAction } from '../actions';

const CATEGORY: Record<WaCategory, { label: string; text: string }> = {
  MARKETING: { label: 'Offer or news', text: 'Discounts, new services, festive wishes.' },
  UTILITY: { label: 'Update', text: 'Something about a client’s own visit or account.' },
};

const STARTERS = [
  {
    label: 'Festive offer',
    body: 'Hi {first_name}, this festive season enjoy 20% off all hair services at {salon_name}. Book your time here: {link}',
  },
  {
    label: 'New service',
    body: 'Hi {first_name}, something new at {salon_name}: keratin treatment for smooth, shiny hair. See times and book: {link}',
  },
  {
    label: 'Come back',
    body: 'Hi {first_name}, we haven’t seen you since {last_visit}. Come in this week and get a free hair spa with any haircut. Book: {link}',
  },
];

export default function TemplatesManager({
  templates,
  salonName,
  readOnly,
}: {
  templates: WaTemplate[];
  salonName: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<WaTemplate | 'new' | null>(null);
  const [deleting, setDeleting] = useState<WaTemplate | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const own = templates.filter((t) => !t.builtIn);
  const builtIn = templates.filter((t) => t.builtIn);

  const submit = (t: WaTemplate) =>
    start(async () => {
      const res = await submitTemplateAction(t.id);
      if (!res.ok) return setNotice({ text: res.error, bad: true });
      setNotice({
        text:
          res.status === 'APPROVED'
            ? `“${t.label}” is approved. You can use it in a campaign now.`
            : `“${t.label}” is with Meta for review. We’ll update it here when they reply.`,
      });
      router.refresh();
    });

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

      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-semibold text-foreground">Your templates</h2>
        {!readOnly && own.length > 0 && (
          <Button icon="PlusIcon" onClick={() => setEditing('new')}>
            New template
          </Button>
        )}
      </div>

      {own.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon="ChatBubbleLeftRightIcon"
            title="Write your first template"
            description="A template is the message for a campaign, like a festive offer. Add the client’s name and your booking link with one tap."
            action={
              !readOnly && (
                <Button icon="PlusIcon" onClick={() => setEditing('new')}>
                  New template
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {own.map((t) => (
            <TemplateCard key={t.id} t={t} salonName={salonName}>
              {!readOnly && (
                <div className="flex flex-wrap gap-2">
                  {(t.status === 'DRAFT' || t.status === 'REJECTED') && (
                    <>
                      <Button size="sm" disabled={pending} onClick={() => submit(t)}>
                        {t.status === 'REJECTED' ? 'Send again' : 'Send for review'}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditing(t)}>
                        Edit
                      </Button>
                    </>
                  )}
                  {t.status !== 'DRAFT' && t.status !== 'REJECTED' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditing({ ...t, id: '' })}
                    >
                      Copy
                    </Button>
                  )}
                  {t.campaigns === 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(t)}>
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </TemplateCard>
          ))}
        </div>
      )}

      <h2 className="mt-10 font-display text-xl font-semibold text-foreground">
        Ready-made by Sanwaro
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Already approved. These go out as automatic messages; “We miss you” can also be used in a
        campaign.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {builtIn.map((t) => (
          <TemplateCard key={t.id} t={t} salonName={salonName} />
        ))}
      </div>

      {editing !== null && (
        <TemplateEditor
          template={editing === 'new' ? null : editing}
          salonName={salonName}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setNotice({ text });
            router.refresh();
          }}
        />
      )}

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title={`Delete ${deleting?.label ?? ''}?`}
        description="No campaign has used it, so it can be removed."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteTemplateAction(deleting!.id);
                  setDeleting(null);
                  if (!res.ok) return setNotice({ text: res.error, bad: true });
                  router.refresh();
                })
              }
            >
              Delete
            </Button>
          </div>
        }
      >
        {null}
      </Modal>
    </div>
  );
}

function TemplateCard({
  t,
  salonName,
  children,
}: {
  t: WaTemplate;
  salonName: string;
  children?: React.ReactNode;
}) {
  const s = TEMPLATE_STATUS[t.status];
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{t.label}</p>
          <p className="text-xs text-muted-foreground">
            {CATEGORY[t.category].label} · {t.language === 'hi' ? 'Hindi' : 'English'}
            {!t.builtIn && ` · ${timeAgo(t.updatedAt)}`}
          </p>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold', s.tone)}>
          {s.label}
        </span>
      </div>
      <Bubble
        text={renderBody(t.body, { ...FIELD_SAMPLES, salon_name: salonName })}
        footer={t.footer}
      />
      {t.status === 'REJECTED' && (
        <p className="text-sm text-danger-foreground">
          Meta said no
          {t.rejectedReason ? `: ${t.rejectedReason.toLowerCase().replace(/_/g, ' ')}` : ''}. Edit
          it and send it again.
        </p>
      )}
      {children}
    </Card>
  );
}

function TemplateEditor({
  template,
  salonName,
  onClose,
  onSaved,
}: {
  template: WaTemplate | null;
  salonName: string;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const copy = template !== null && !template.id;
  const [label, setLabel] = useState(
    template ? (copy ? `${template.label} copy`.slice(0, 60) : template.label) : ''
  );
  const [category, setCategory] = useState<WaCategory>(template?.category ?? 'MARKETING');
  const [language, setLanguage] = useState<'en' | 'hi'>(template?.language ?? 'en');
  const [body, setBody] = useState(template?.body ?? '');
  const [footer, setFooter] = useState(template?.footer ?? 'Reply STOP to stop messages');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const problem = body.trim().length >= 10 ? bodyProblem(body.trim()) : null;

  const insert = (key: string) => {
    const el = area.current;
    const token = `{${key}}`;
    if (!el) return setBody((b) => b + token);
    const { selectionStart: a, selectionEnd: b } = el;
    const next = body.slice(0, a) + token + body.slice(b);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
    });
  };

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveTemplateAction({
        id: template?.id || undefined,
        label,
        category,
        language,
        body,
        footer,
      });
      if (!res.ok) return setError(res.error);
      onSaved(`“${label.trim()}” is saved as a draft. Send it for review when it’s ready.`);
    });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={template?.id ? 'Edit template' : 'New template'}
      description="Write it the way you’d text a client. Fields in {curly brackets} are filled in for each person."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={pending || !!problem} onClick={save}>
            Save draft
          </Button>
        </div>
      }
    >
      <div className="grid gap-6 md:grid-cols-[1fr_17rem]">
        <div className="flex flex-col gap-4">
          {!template && (
            <div>
              <p className="text-sm font-semibold text-foreground">Start from</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setBody(s.body);
                      if (!label) setLabel(s.label);
                    }}
                    className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Input
            label="Name (only you see it)"
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Diwali offer"
          />
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Kind"
              value={category}
              onChange={(e) => setCategory(e.target.value as WaCategory)}
              hint={CATEGORY[category].text}
            >
              {(Object.keys(CATEGORY) as WaCategory[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY[c].label}
                </option>
              ))}
            </Select>
            <Select
              label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
            </Select>
          </div>
          <div>
            <Textarea
              ref={area}
              label="Message"
              rows={6}
              maxLength={1024}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              error={problem ?? undefined}
              hint={`${body.length} / 1,024`}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="py-1 text-xs font-semibold text-muted-foreground">Add:</span>
              {CAMPAIGN_FIELDS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => insert(f.key)}
                  className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary-dark hover:bg-primary hover:text-white"
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <Input
            label="Footer (optional)"
            value={footer}
            maxLength={60}
            onChange={(e) => setFooter(e.target.value)}
            hint="Small grey line under the message."
          />
          {error && (
            <p role="alert" className="text-sm font-medium text-danger-foreground">
              {error}
            </p>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-foreground">Preview</p>
          <Bubble
            text={renderBody(body, { ...FIELD_SAMPLES, salon_name: salonName })}
            footer={footer.trim() || null}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Meta turns down messages that read like spam, ask for payment details or have no clear
            purpose. Keep it short and friendly.
          </p>
        </div>
      </div>
    </Modal>
  );
}
