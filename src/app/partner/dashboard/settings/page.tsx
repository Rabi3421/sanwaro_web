import AccountSettings from '@/components/account/AccountSettings';
import { requireMembership } from '@/server/auth/roles';
import { formatPhone } from '@/server/phone';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { user } = await requireMembership(['OWNER'], '/partner/dashboard/settings');
  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Settings</h1>
      <p className="mt-1 text-muted-foreground">
        Your login details. Changing either signs out your other devices.
      </p>
      <div className="mt-8">
        <AccountSettings
          phone={formatPhone(user.phone)}
          email={user.email}
          hasPassword={user.hasPassword}
          canSkipCurrent={user.sessionMethod === 'otp'}
        />
      </div>
    </>
  );
}
