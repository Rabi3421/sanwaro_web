import React from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/AppIcon';
import { requireMembership } from '@/server/auth/roles';
import { waStatus } from '@/server/whatsapp';
import { getAutomations, messageLog, waOverview } from '@/server/wa';
import { RATE_INR } from '@/lib/whatsapp';
import WaHeader from './WaHeader';
import MessageLog from './MessageLog';

export const metadata = { title: 'WhatsApp' };

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export default async function WhatsAppPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/whatsapp');
  const salonId = membership.salonId;
  const [o, log, autos] = await Promise.all([
    waOverview(salonId),
    messageLog(salonId, { limit: 30 }),
    getAutomations(salonId),
  ]);
  const status = waStatus();
  const on = autos.filter((a) => a.enabled).length;
  const cost = o.marketing * RATE_INR.MARKETING + o.utility * RATE_INR.UTILITY;

  const stats = [
    { label: 'Sent', value: o.sent.toLocaleString('en-IN'), note: 'Last 30 days' },
    { label: 'Delivered', value: pct(o.delivered, o.sent), note: `${o.delivered} of ${o.sent}` },
    { label: 'Read', value: pct(o.read, o.delivered), note: 'Of those delivered' },
    {
      label: 'Failed',
      value: o.failed.toLocaleString('en-IN'),
      note: o.failed ? 'See the log below' : 'None',
    },
  ];

  return (
    <>
      <WaHeader
        salonId={membership.salonId}
        active="/partner/dashboard/whatsapp"
        live={status.live}
        text="Send offers to a group of clients and let Sanwaro send booking confirmations, reminders and receipts on WhatsApp."
      />

      {!status.live && (
        <Card className="mt-6 border-warning bg-warning-soft">
          <p className="flex items-start gap-3 text-sm text-foreground">
            <Icon
              name="InformationCircleIcon"
              size={20}
              className="mt-0.5 shrink-0 text-warning-foreground"
            />
            <span>
              <b>Test mode.</b> WhatsApp isn’t connected on this server yet, so messages are written
              to the log below instead of being sent, and new templates are approved at once.
              Everything else works the same.
            </span>
          </p>
        </Card>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-sm font-semibold text-muted-foreground">{s.label}</p>
            <p className="mt-1 font-display text-3xl font-semibold text-foreground">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card padding="none" className="lg:col-span-2">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-xl font-semibold text-foreground">Recent messages</h2>
          </div>
          <MessageLog rows={log} />
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="font-display text-xl font-semibold text-foreground">This month</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Offers and campaigns</dt>
                <dd className="font-semibold">{o.marketing}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Bookings and receipts</dt>
                <dd className="font-semibold">{o.utility}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <dt className="text-muted-foreground">WhatsApp charges, roughly</dt>
                <dd className="font-semibold">
                  ₹{cost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Meta charges about ₹{RATE_INR.MARKETING} for an offer and ₹{RATE_INR.UTILITY} for a
              booking or receipt message.
            </p>
          </Card>

          <Card>
            <h2 className="font-display text-xl font-semibold text-foreground">
              Automatic messages
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {on ? `${on} of ${autos.length} are on.` : 'All are off.'}
            </p>
            <Link
              href="/partner/dashboard/whatsapp/automations"
              className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary-dark hover:underline"
            >
              Choose which to send <Icon name="ArrowRightIcon" size={14} />
            </Link>
          </Card>

          <Card>
            <h2 className="font-display text-xl font-semibold text-foreground">Opted out</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {o.optedOut
                ? `${o.optedOut} client${o.optedOut === 1 ? '' : 's'} won’t get messages.`
                : 'No one has opted out.'}{' '}
              Clients can reply STOP at any time; you can also stop messages for a client from their
              profile in Clients.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
