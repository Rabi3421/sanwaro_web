import Card, { CardHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import { requirePlatformRole } from '@/server/auth/session';
import { recoveryCodesLeft } from '@/server/auth/two-step';
import { sql } from '@/server/db';
import { formatDateTime } from '@/lib/datetime';
import RenewCodes from './RenewCodes';

export const metadata = { title: 'Security' };

export default async function SecurityPage() {
  const user = await requirePlatformRole(['SUPER_ADMIN', 'EXECUTIVE'], '/admin/security');
  const [[row], left] = await Promise.all([
    sql<
      { enabledAt: Date | null }[]
    >`select totp_enabled_at as "enabledAt" from users where id = ${user.id}`,
    recoveryCodesLeft(user.id),
  ]);

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Security</h1>
      <p className="mt-1 text-muted-foreground">Your admin sign-in.</p>

      <Card className="mt-8 max-w-2xl">
        <CardHeader
          title="Two-step sign-in"
          action={
            <Badge tone="success" dot>
              On
            </Badge>
          }
        />
        <p className="mt-3 text-sm text-muted-foreground">
          Each new sign-in asks for a code from your authenticator app. Turned on{' '}
          {formatDateTime(row?.enabledAt)}. It can’t be turned off for admin accounts.
        </p>
        <div className="mt-6 border-t border-border pt-5">
          <p className="font-bold text-foreground">Recovery codes</p>
          <p
            className={
              left <= 3
                ? 'mt-1 text-sm font-semibold text-warning-foreground'
                : 'mt-1 text-sm text-muted-foreground'
            }
          >
            {left} of 10 left.{left <= 3 && ' Make a new set soon.'}
          </p>
          <RenewCodes />
        </div>
        <p className="mt-6 border-t border-border pt-5 text-sm text-muted-foreground">
          New phone? Ask another super admin to reset your two-step sign-in, then set it up again on
          your next sign-in.
        </p>
      </Card>
    </>
  );
}
