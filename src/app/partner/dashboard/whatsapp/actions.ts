'use server';

import { revalidatePath } from 'next/cache';
import { requireMembership } from '@/server/auth/roles';
import { proOnly } from '@/server/entitlements';
import { PRO_AUTOMATIONS } from '@/lib/plans';
import {
  audienceSize,
  cancelCampaign,
  createCampaign,
  deleteTemplate,
  saveTemplate,
  setAutomation,
  setClientOptOut,
  submitTemplate,
} from '@/server/wa';
import { replyTemplate, replyText, setThreadDone, threadForClient } from '@/server/inbox';
import { isSegment } from '@/lib/clients';

const BASE = '/partner/dashboard/whatsapp';
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
const notFound = { ok: false as const, error: 'Not found.' };
const viewOnly = { ok: false as const, error: 'You can only view this salon.' };

/** The salon always comes from the signed-in owner, never from the browser. */
async function owner(path: string) {
  const { user, membership } = await requireMembership(['OWNER'], path);
  return { userId: user.id, salonId: membership.salonId, viewOnly: !!membership.viewOnly };
}

export async function saveTemplateAction(input: unknown) {
  const o = await owner(`${BASE}/templates`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  const res = await saveTemplate(o.salonId, o.userId, input);
  revalidatePath(`${BASE}/templates`);
  return res;
}

export async function submitTemplateAction(id: string) {
  const o = await owner(`${BASE}/templates`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(id)) return notFound;
  const res = await submitTemplate(o.salonId, o.userId, id);
  revalidatePath(`${BASE}/templates`);
  return res;
}

export async function deleteTemplateAction(id: string) {
  const o = await owner(`${BASE}/templates`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(id)) return notFound;
  const res = await deleteTemplate(o.salonId, o.userId, id);
  revalidatePath(`${BASE}/templates`);
  return res;
}

export async function audienceAction(segment: string) {
  const o = await owner(`${BASE}/campaigns`);
  if (await proOnly(o.salonId, 'whatsapp')) return { count: 0, optedOut: 0, blocked: 0 };
  if (!isSegment(segment)) return { count: 0, optedOut: 0, blocked: 0 };
  return audienceSize(o.salonId, segment);
}

export async function createCampaignAction(input: unknown) {
  const o = await owner(`${BASE}/campaigns`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  const res = await createCampaign(o.salonId, o.userId, input);
  revalidatePath(`${BASE}/campaigns`);
  revalidatePath(BASE);
  return res;
}

export async function cancelCampaignAction(id: string) {
  const o = await owner(`${BASE}/campaigns`);
  if (o.viewOnly) return viewOnly;
  if (!isId(id)) return notFound;
  const res = await cancelCampaign(o.salonId, o.userId, id);
  revalidatePath(`${BASE}/campaigns`);
  return res;
}

export async function setAutomationAction(key: string, enabled: boolean) {
  const o = await owner(`${BASE}/automations`);
  if (PRO_AUTOMATIONS.includes(String(key))) {
    const locked = await proOnly(o.salonId, 'whatsapp');
    if (locked) return locked;
  }
  if (o.viewOnly) return viewOnly;
  const res = await setAutomation(o.salonId, o.userId, String(key), !!enabled);
  revalidatePath(`${BASE}/automations`);
  return res;
}

export async function setOptOutAction(customerId: string, optedOut: boolean) {
  const o = await owner('/partner/dashboard/customers');
  if (o.viewOnly) return viewOnly;
  if (!isId(customerId)) return notFound;
  const res = await setClientOptOut(o.salonId, o.userId, customerId, !!optedOut);
  revalidatePath('/partner/dashboard/customers');
  return res;
}

// ---- inbox ----

export async function replyTextAction(threadId: string, text: string) {
  const o = await owner(`${BASE}/inbox`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(threadId)) return notFound;
  const res = await replyText(o.salonId, o.userId, threadId, String(text ?? ''));
  revalidatePath(`${BASE}/inbox`);
  return res;
}

export async function replyTemplateAction(threadId: string, templateId: string) {
  const o = await owner(`${BASE}/inbox`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(threadId) || !isId(templateId)) return notFound;
  const res = await replyTemplate(o.salonId, o.userId, threadId, templateId);
  revalidatePath(`${BASE}/inbox`);
  return res;
}

export async function setThreadDoneAction(threadId: string, done: boolean) {
  const o = await owner(`${BASE}/inbox`);
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(threadId)) return notFound;
  const res = await setThreadDone(o.salonId, threadId, !!done);
  revalidatePath(`${BASE}/inbox`);
  return res;
}

export async function openChatAction(customerId: string) {
  const o = await owner('/partner/dashboard/customers');
  const locked = await proOnly(o.salonId, 'whatsapp');
  if (locked) return locked;
  if (o.viewOnly) return viewOnly;
  if (!isId(customerId)) return notFound;
  return threadForClient(o.salonId, o.userId, customerId);
}
