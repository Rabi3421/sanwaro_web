'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/AppIcon';
import { Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { AUTOMATIONS, FIELD_SAMPLES, renderBody } from '@/lib/whatsapp';
import type { ChatMessage, InboxFilter, ThreadDetail, ThreadRow } from '@/server/inbox';
import { replyTemplateAction, replyTextAction, setThreadDoneAction } from '../actions';

const TABS: { value: InboxFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'unread', label: 'Unread' },
  { value: 'done', label: 'Done' },
];

const IST = { timeZone: 'Asia/Kolkata' } as const;
const time = (d: Date) =>
  new Date(d).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' });
const dayKey = (d: Date) => new Date(d).toLocaleDateString('en-CA', IST);
function dayLabel(d: Date) {
  const k = dayKey(d);
  if (k === dayKey(new Date())) return 'Today';
  if (k === dayKey(new Date(Date.now() - 864e5))) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-IN', {
    ...IST,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
const listTime = (d: Date) => (dayKey(d) === dayKey(new Date()) ? time(d) : dayLabel(d));

const kindLabel = (m: ChatMessage) =>
  m.campaign
    ? `Campaign · ${m.campaign}`
    : m.kind === 'REPLY' || m.kind === 'CHAT_TEMPLATE'
      ? m.sentBy
        ? `${m.sentBy}${m.kind === 'CHAT_TEMPLATE' ? ' · template' : ''}`
        : null
      : (AUTOMATIONS.find((a) => a.key === m.kind)?.label ?? null);

type Tpl = { id: string; label: string; body: string };

export default function InboxView({
  threads,
  thread,
  templates,
  filter,
  q,
  bookingLink,
  salonName,
  readOnly,
}: {
  threads: ThreadRow[];
  thread: ThreadDetail | null;
  templates: Tpl[];
  filter: InboxFilter;
  q: string;
  bookingLink: string;
  salonName: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState(q);
  const href = (p: { f?: InboxFilter; q?: string; t?: string | null }) => {
    const sp = new URLSearchParams();
    const f = p.f ?? filter;
    if (f !== 'open') sp.set('f', f);
    const qq = p.q ?? q;
    if (qq) sp.set('q', qq);
    const t = p.t === undefined ? thread?.id : p.t;
    if (t) sp.set('t', t);
    const s = sp.toString();
    return s ? `${path}?${s}` : path;
  };

  // New messages arrive by webhook; look for them every few seconds while the tab is open.
  useEffect(() => {
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 8000);
    return () => clearInterval(tick);
  }, [router]);

  return (
    <div className="mt-6 grid h-[calc(100vh-15rem)] min-h-[520px] overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[20rem_1fr]">
      {/* Conversations */}
      <aside
        className={cn(
          'flex min-h-0 flex-col border-border md:border-r',
          thread && 'hidden md:flex'
        )}
      >
        <div className="border-b border-border p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              router.push(href({ q: search.trim(), t: null }));
            }}
          >
            <label className="sr-only" htmlFor="inbox-search">
              Search conversations
            </label>
            <div className="relative">
              <Icon
                name="MagnifyingGlassIcon"
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="inbox-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or number"
                className="h-10 w-full rounded-full border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
              />
            </div>
          </form>
          <div className="mt-3 flex gap-1" role="tablist">
            {TABS.map((t) => (
              <Link
                key={t.value}
                role="tab"
                aria-selected={filter === t.value}
                href={href({ f: t.value, t: null })}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-bold',
                  filter === t.value
                    ? 'bg-primary-soft text-primary-dark'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                {t.label}
              </Link>
            ))}
          </div>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {threads.length === 0 && (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              {q
                ? 'No conversation matches.'
                : filter === 'done'
                  ? 'Nothing marked done yet.'
                  : 'No messages yet. When a client replies to your WhatsApp messages, it shows up here.'}
            </li>
          )}
          {threads.map((t) => (
            <li key={t.id}>
              <Link
                href={href({ t: t.id })}
                scroll={false}
                className={cn(
                  'flex gap-3 border-b border-border px-4 py-3 hover:bg-muted',
                  t.id === thread?.id && 'bg-primary-soft hover:bg-primary-soft'
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-foreground">
                  {initials(t.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span
                      className={cn('truncate text-sm', t.unread ? 'font-bold' : 'font-semibold')}
                    >
                      {t.name}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 text-[11px]',
                        t.unread ? 'font-bold text-primary-dark' : 'text-muted-foreground'
                      )}
                    >
                      {listTime(t.lastMessageAt)}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {t.lastPreview || ' '}
                    </span>
                    {t.unread > 0 && (
                      <span className="shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-bold text-white">
                        {t.unread}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>

      {/* The conversation */}
      {thread ? (
        <Chat
          key={thread.id}
          thread={thread}
          templates={templates}
          backHref={href({ t: null })}
          bookingLink={bookingLink}
          salonName={salonName}
          readOnly={readOnly}
        />
      ) : (
        <div className="hidden flex-col items-center justify-center gap-3 p-8 text-center md:flex">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Icon name="ChatBubbleLeftRightIcon" size={26} />
          </span>
          <p className="font-display text-xl font-semibold">Pick a conversation</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            To message a client who hasn’t written, open them in Clients and press “Message on
            WhatsApp”.
          </p>
        </div>
      )}
    </div>
  );
}

function initials(name: string) {
  const p = name.replace(/^\+/, '').trim().split(/\s+/);
  return /^\d/.test(p[0] ?? '') ? '#' : ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase();
}

function Ticks({ m }: { m: ChatMessage }) {
  if (m.status === 'FAILED')
    return (
      <Icon name="ExclamationCircleIcon" size={14} className="text-danger" aria-label="Not sent" />
    );
  if (m.status === 'QUEUED')
    return <Icon name="ClockIcon" size={13} className="text-[#667781]" aria-label="Waiting" />;
  const two = m.status === 'DELIVERED' || m.status === 'READ';
  return (
    <span
      aria-label={m.status === 'READ' ? 'Read' : two ? 'Delivered' : 'Sent'}
      className={cn(
        'text-[12px] font-bold leading-none',
        m.status === 'READ' ? 'text-[#53BDEB]' : 'text-[#667781]'
      )}
    >
      {two ? '✓✓' : '✓'}
    </span>
  );
}

function Chat({
  thread: t,
  templates,
  backHref,
  bookingLink,
  salonName,
  readOnly,
}: {
  thread: ThreadDetail;
  templates: Tpl[];
  backHref: string;
  bookingLink: string;
  salonName: string;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [tplId, setTplId] = useState(templates[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const count = t.messages.length;
  const open = !!t.windowEndsAt;
  const first = (t.name.split(/\s+/)[0] ?? '').replace(/^\+.*/, '');
  const quick = [
    `Hi${first ? ` ${first}` : ''}! `,
    'Yes, that time is free. Shall I book it for you?',
    `You can pick a time here: ${bookingLink}`,
    'Thank you! See you soon.',
  ];

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const send = () =>
    start(async () => {
      setError(null);
      const res = await replyTextAction(t.id, text);
      if (!res.ok) return setError(res.error);
      setText('');
      router.refresh();
    });

  const sendTemplate = () =>
    start(async () => {
      setError(null);
      const res = await replyTemplateAction(t.id, tplId);
      if (!res.ok) return setError(res.error);
      router.refresh();
    });

  const toggleDone = () =>
    start(async () => {
      const res = await setThreadDoneAction(t.id, !t.done);
      if (!res.ok) return setError(res.error);
      router.push(backHref);
      router.refresh();
    });

  let lastDay = '';
  const tpl = templates.find((x) => x.id === tplId);

  return (
    <section className="flex min-h-0 flex-col" aria-label={`Conversation with ${t.name}`}>
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Link
          href={backHref}
          className="rounded-full p-1.5 hover:bg-muted md:hidden"
          aria-label="Back"
        >
          <Icon name="ArrowLeftIcon" size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-foreground">{t.name}</p>
          <p className="text-xs text-muted-foreground">
            {t.phone}
            {t.customerId && (
              <>
                {' · '}
                <Link
                  href={`/partner/dashboard/customers?id=${t.customerId}`}
                  className="font-semibold text-primary-dark hover:underline"
                >
                  Client profile
                </Link>
              </>
            )}
          </p>
        </div>
        {!readOnly && (
          <Button
            size="sm"
            variant="secondary"
            icon={t.done ? 'ArrowUturnLeftIcon' : 'CheckIcon'}
            disabled={pending}
            onClick={toggleDone}
          >
            {t.done ? 'Reopen' : 'Done'}
          </Button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[#EFEAE2] px-3 py-4 sm:px-6">
        {t.messages.length === 0 && (
          <p className="mx-auto mt-8 max-w-xs rounded-lg bg-white/80 px-3 py-2 text-center text-xs text-[#54656F]">
            No messages with this client yet.
          </p>
        )}
        {t.messages.map((m) => {
          const day = dayLabel(m.createdAt);
          const showDay = day !== lastDay;
          lastDay = day;
          const out = m.direction === 'OUT';
          const label = out ? kindLabel(m) : null;
          return (
            <React.Fragment key={m.id}>
              {showDay && (
                <p className="my-3 text-center">
                  <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#54656F] shadow-sm">
                    {day}
                  </span>
                </p>
              )}
              <div className={cn('mb-1.5 flex', out ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-xl px-3 py-2 text-sm text-[#111B21] shadow-sm sm:max-w-[70%]',
                    out ? 'rounded-tr-sm bg-[#D9FDD3]' : 'rounded-tl-sm bg-white',
                    m.status === 'FAILED' && 'ring-1 ring-danger'
                  )}
                >
                  {label && <p className="mb-0.5 text-[11px] font-bold text-[#1F7A5C]">{label}</p>}
                  {m.mediaType && <Media id={m.id} type={m.mediaType} />}
                  {m.body && <p className="whitespace-pre-wrap break-words">{linkify(m.body)}</p>}
                  <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-[#667781]">
                    {time(m.createdAt)}
                    {out && <Ticks m={m} />}
                  </p>
                  {m.status === 'FAILED' && m.error && (
                    <p className="mt-1 text-xs text-danger-foreground">{m.error}</p>
                  )}
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={end} />
      </div>

      {!readOnly && (
        <footer className="border-t border-border p-3">
          {error && (
            <p role="alert" className="mb-2 text-sm font-medium text-danger-foreground">
              {error}
            </p>
          )}
          {open ? (
            <>
              <div className="mb-2 flex gap-1.5 overflow-x-auto">
                {quick.map((qv) => (
                  <button
                    key={qv}
                    type="button"
                    onClick={() => setText((s) => (s ? `${s.trimEnd()} ${qv}` : qv))}
                    className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted"
                  >
                    {qv.length > 34 ? qv.slice(0, 32) + '…' : qv.trim()}
                  </button>
                ))}
              </div>
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (text.trim()) send();
                }}
              >
                <label htmlFor="reply" className="sr-only">
                  Message
                </label>
                <textarea
                  id="reply"
                  rows={1}
                  value={text}
                  maxLength={4096}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (text.trim() && !pending) send();
                    }
                  }}
                  placeholder="Type a message"
                  className="max-h-40 min-h-[44px] flex-1 resize-y rounded-2xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-primary"
                />
                <Button type="submit" icon="PaperAirplaneIcon" disabled={pending || !text.trim()}>
                  Send
                </Button>
              </form>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Enter sends, Shift + Enter for a new line. You can reply freely until{' '}
                {time(t.windowEndsAt!)}
                {dayKey(t.windowEndsAt!) !== dayKey(new Date()) ? ' tomorrow' : ''}.
              </p>
            </>
          ) : t.optedOut ? (
            <p className="text-sm text-muted-foreground">
              This client stopped WhatsApp messages. If they write to you, you can reply for 24
              hours.
            </p>
          ) : templates.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                {t.lastInboundAt
                  ? 'It’s been over 24 hours since they wrote, so WhatsApp only allows an approved template. When they reply, you can chat freely again.'
                  : 'They haven’t written yet, so start with an approved template. When they reply, you can chat freely.'}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Select
                  label="Template"
                  hideLabel
                  value={tplId}
                  onChange={(e) => setTplId(e.target.value)}
                  containerClassName="flex-1"
                >
                  {templates.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </Select>
                <Button
                  icon="PaperAirplaneIcon"
                  disabled={pending || !tplId}
                  onClick={sendTemplate}
                >
                  Send template
                </Button>
              </div>
              {tpl && (
                <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
                  {renderBody(tpl.body, {
                    ...FIELD_SAMPLES,
                    first_name: first || FIELD_SAMPLES.first_name,
                    client_name: t.name,
                    salon_name: salonName,
                    link: bookingLink,
                  })}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              It’s been over 24 hours since they wrote. To message them now you need an approved
              template.{' '}
              <Link
                href="/partner/dashboard/whatsapp/templates"
                className="font-bold text-primary-dark"
              >
                Write one
              </Link>
              .
            </p>
          )}
        </footer>
      )}
    </section>
  );
}

function Media({ id, type }: { id: string; type: string }) {
  const src = `/api/whatsapp/media/${id}`;
  if (type === 'image' || type === 'sticker')
    return (
      // A private file behind the owner's sign-in: next/image can't fetch or cache it.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt="Photo from the client"
        className="mb-1 max-h-72 rounded-lg"
        loading="lazy"
      />
    );
  if (type === 'audio') return <audio controls src={src} className="mb-1 max-w-full" />;
  if (type === 'video') return <video controls src={src} className="mb-1 max-h-72 rounded-lg" />;
  return (
    <a
      href={src}
      className="mb-1 flex items-center gap-2 rounded-lg bg-black/5 px-3 py-2 text-sm font-semibold"
    >
      <Icon name="DocumentArrowDownIcon" size={18} /> Download file
    </a>
  );
}

/** Makes links in a message clickable. */
function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a
        key={i}
        href={p}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="text-[#027EB5] underline"
      >
        {p}
      </a>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    )
  );
}
