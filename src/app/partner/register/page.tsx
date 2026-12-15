import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';
import Badge from '@/components/ui/Badge';
import { getCurrentUser } from '@/server/auth/session';
import { createDraft, getLatestApplication, isEditable } from '@/server/applications';
import { formatPhone } from '@/server/phone';
import { PhoneLogin } from '@/app/(auth)/login/LoginForm';
import { STATUS_LABEL, type Application } from '@/lib/onboarding';
import Wizard from './Wizard';
import { startApplication } from './actions';

export const metadata: Metadata = { title: 'List your salon' };

function TopBar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <Link href="/">
          <Image
            src="/assets/brand/logo-terracotta.png"
            alt="Sanwaro"
            width={120}
            height={34}
            priority
          />
        </Link>
        {signedIn && (
          <form action="/logout" method="post">
            <button className="text-sm font-semibold text-muted-foreground hover:text-foreground">
              Sign out
            </button>
          </form>
        )}
      </div>
    </header>
  );
}

const benefits = [
  ['CalendarDaysIcon', 'Online bookings and a live walk-in queue'],
  ['BanknotesIcon', 'Billing with UPI QR and daily earnings'],
  ['UserGroupIcon', 'Staff logins and commission, done for you'],
] as const;

export default async function RegisterPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <>
        <TopBar signedIn={false} />
        <main className="mx-auto grid max-w-5xl gap-12 px-5 py-12 md:grid-cols-2 md:py-20">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">
              Free for salons
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-foreground md:text-5xl">
              Put your salon on Sanwaro
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              Fill one form in about 10 minutes. Our team verifies your shop, then we email your
              login.
            </p>
            <ul className="mt-8 space-y-4">
              {benefits.map(([icon, text]) => (
                <li key={text} className="flex items-center gap-3 text-foreground">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Icon name={icon} size={20} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-card md:p-8">
            <h2 className="text-xl font-bold text-foreground">Start with your mobile number</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use the owner’s number. You can save and finish the form later.
            </p>
            <div className="mt-6">
              <PhoneLogin next="/partner/register" />
            </div>
          </div>
        </main>
      </>
    );
  }

  let app = await getLatestApplication(user.id);
  if (!app) app = await createDraft(user.id);

  return (
    <>
      <TopBar signedIn />
      <main className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        {isEditable(app.status) ? (
          <Wizard initial={app} phone={formatPhone(user.phone)} />
        ) : (
          <StatusView app={app} />
        )}
      </main>
    </>
  );
}

const timeline: { key: Application['status'][]; label: string; text: string }[] = [
  {
    key: ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED'],
    label: 'Submitted',
    text: 'We have your details and photos.',
  },
  {
    key: ['IN_REVIEW', 'APPROVED', 'REJECTED'],
    label: 'In review',
    text: 'A Sanwaro executive is checking your shop. They may call you.',
  },
  {
    key: ['APPROVED'],
    label: 'Approved',
    text: 'We email your login. Your salon goes live for customers.',
  },
];

function StatusView({ app }: { app: Application }) {
  if (app.status === 'REJECTED') {
    return (
      <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
        <Badge tone="danger" dot>
          Not approved
        </Badge>
        <h1 className="mt-4 font-display text-3xl font-semibold text-foreground">
          We couldn’t approve {app.salonName}
        </h1>
        {app.reviewNote && (
          <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-foreground">“{app.reviewNote}”</p>
        )}
        <p className="mt-4 text-muted-foreground">If things have changed, you can apply again.</p>
        <form
          action={async () => {
            'use server';
            await startApplication();
          }}
          className="mt-6"
        >
          <button className="btn-primary inline-flex h-12 items-center rounded-full px-6 text-sm">
            Start a new application
          </button>
        </form>
      </div>
    );
  }

  const approved = app.status === 'APPROVED';
  return (
    <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
      <div className="flex items-center justify-between gap-4">
        <Badge tone={approved ? 'success' : 'warning'} dot>
          {STATUS_LABEL[app.status]}
        </Badge>
        <span className="text-sm text-muted-foreground">Ref {app.refCode}</span>
      </div>
      <h1 className="mt-4 font-display text-3xl font-semibold text-foreground">
        {approved ? `${app.salonName} is approved` : `Thanks! ${app.salonName} is with our team`}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {approved
          ? `We sent your login link to ${app.ownerEmail}. Open it to set your password.`
          : 'Verification usually takes up to 2 working days. We’ll SMS and email you when it’s done.'}
      </p>
      <ol className="mt-8 space-y-5">
        {timeline.map((t, i) => {
          const done = t.key.includes(app.status);
          return (
            <li key={t.label} className="flex gap-4">
              <span
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  done ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                }`}
              >
                {done ? <Icon name="CheckIcon" size={16} /> : i + 1}
              </span>
              <div>
                <p className="font-semibold text-foreground">{t.label}</p>
                <p className="text-sm text-muted-foreground">{t.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
      {approved && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="btn-primary inline-flex h-12 items-center rounded-full px-6 text-sm"
          >
            Go to sign in
          </Link>
          <Link
            href={`/forgot-password?expired=1${app.ownerEmail ? `&email=${encodeURIComponent(app.ownerEmail)}` : ''}`}
            className="text-sm font-semibold text-primary-dark hover:underline"
          >
            Didn’t get the email? Send a new link
          </Link>
        </div>
      )}
    </div>
  );
}
