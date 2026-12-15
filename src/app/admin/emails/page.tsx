import Link from 'next/link';
import Card, { CardHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import EmailList from '@/components/admin/EmailList';
import { requirePlatformRole } from '@/server/auth/session';
import { emailBody, emailStats, listEmails } from '@/server/email-admin';
import { cn } from '@/lib/cn';
import TestEmail from './TestEmail';

export const metadata = { title: 'Emails' };

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; id?: string }>;
}) {
  const me = await requirePlatformRole(['SUPER_ADMIN'], '/admin/emails');
  const sp = await searchParams;
  const filter = sp.show === 'failed' ? 'failed' : 'all';
  const id = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
  const [stats, rows, open] = await Promise.all([
    emailStats(),
    listEmails(filter),
    id ? emailBody(id) : null,
  ]);
  const providerName = { brevo: 'Brevo', resend: 'Resend' } as const;

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Emails</h1>
      <p className="mt-1 text-muted-foreground">
        Every email Sanwaro sends: application received, approvals, logins, password links.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader title="Sending from" />
          <div className="mt-3 space-y-3 text-sm">
            {stats.provider ? (
              <p>
                <Badge tone="success" dot>
                  {providerName[stats.provider]}
                </Badge>{' '}
                <span className="font-semibold text-foreground">
                  {stats.from ?? 'EMAIL_FROM is not set'}
                </span>
              </p>
            ) : (
              <div className="rounded-xl bg-warning-soft px-4 py-3 text-warning-foreground">
                <p className="font-semibold">No email provider is set up.</p>
                <p className="mt-1">
                  Emails are printed to the server log instead. To send from your own address, add
                  to the environment: <code>BREVO_API_KEY</code> and{' '}
                  <code>EMAIL_FROM=&quot;Sanwaro &lt;you@yourmail.com&gt;&quot;</code> (confirm that
                  address under Senders in Brevo). Or <code>RESEND_API_KEY</code> with a verified
                  domain.
                </p>
              </div>
            )}
            <TestEmail initial={me.email ?? ''} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Last 7 days" />
          <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[
              ['Sent', stats.sent],
              ['Failed', stats.failed],
              ['Dev only', stats.logged],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-muted px-2 py-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-display text-2xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardHeader title="Sent emails" />
            <div className="flex gap-1">
              {(['all', 'failed'] as const).map((f) => (
                <Link
                  key={f}
                  href={f === 'all' ? '/admin/emails' : '/admin/emails?show=failed'}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-xs font-bold',
                    filter === f
                      ? 'bg-primary-soft text-primary-dark'
                      : 'text-muted-foreground hover:bg-muted'
                  )}
                >
                  {f === 'all' ? 'All' : 'Failed'}
                </Link>
              ))}
            </div>
          </div>
          <div className="mt-2">
            <EmailList rows={rows} canOpen />
          </div>
        </Card>
        <Card className="lg:sticky lg:top-10 lg:self-start">
          {open ? (
            <>
              <CardHeader title={open.subject} description={`To ${open.to}`} />
              {open.html ? (
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={open.html}
                  className="mt-4 h-[640px] w-full rounded-xl border border-border bg-white"
                />
              ) : (
                <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-muted p-4 text-sm">
                  {open.text}
                </pre>
              )}
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pick an email to see it the way the owner did.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
