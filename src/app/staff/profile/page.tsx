import Card, { CardHeader } from '@/components/ui/Card';
import AccountSettings from '@/components/account/AccountSettings';
import { staffMe } from '@/server/staff-portal';
import { formatPhone } from '@/server/phone';
import { ACCESS } from '@/lib/staff';
import StaffShell from '../StaffShell';
import { requireStaff } from '../guard';

export const metadata = { title: 'Profile' };

export default async function StaffProfilePage() {
  const { user, membership, memberships, viewer } = await requireStaff('/staff/profile');
  const me = await staffMe(viewer);
  const since = me
    ? new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(me.since)
    : '—';
  return (
    <StaffShell
      frontDesk={viewer.role === 'RECEPTION'}
      salonName={membership.salonName}
      who="Profile"
      canSwitch={memberships.length > 1}
    >
      <h1 className="font-display text-3xl font-semibold text-foreground">
        {user.name ?? 'Profile'}
      </h1>
      <Card className="mt-6">
        <CardHeader title={`At ${membership.salonName}`} />
        <dl className="mt-3 grid grid-cols-[9rem_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">Job title</dt>
          <dd className="font-semibold text-foreground">{me?.jobTitle ?? '—'}</dd>
          <dt className="text-muted-foreground">Access</dt>
          <dd className="text-foreground">
            <b>{ACCESS[viewer.role].label}</b>{' '}
            <span className="text-muted-foreground">— {ACCESS[viewer.role].text}</span>
          </dd>
          <dt className="text-muted-foreground">Takes customers</dt>
          <dd className="text-foreground">{me?.servesCustomers ? 'Yes' : 'No'}</dd>
          <dt className="text-muted-foreground">Staff ID</dt>
          <dd className="font-mono text-foreground">{me?.staffCode ?? '—'}</dd>
          <dt className="text-muted-foreground">On the team since</dt>
          <dd className="text-foreground">{since}</dd>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Only the owner can change your title, access or pay.
        </p>
      </Card>
      <div className="mt-6">
        <AccountSettings
          phone={formatPhone(user.phone)}
          email={user.email}
          hasPassword={user.hasPassword}
          canSkipCurrent={user.sessionMethod === 'otp'}
        />
      </div>
    </StaffShell>
  );
}
