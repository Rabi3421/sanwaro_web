import { notFound } from 'next/navigation';
import { requireMembership } from '@/server/auth/roles';
import { getSalonProfile } from '@/server/salon-profile';
import { formatPhone } from '@/server/phone';
import { getTaxSettings } from '@/server/tax';
import ProfileForm from './ProfileForm';
import TaxCard from './TaxCard';

export const metadata = { title: 'Business profile' };

export default async function ProfilePage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/profile');
  const [profile, tax] = await Promise.all([
    getSalonProfile(membership.salonId),
    getTaxSettings(membership.salonId),
  ]);
  if (!profile) notFound();
  return (
    <>
      <ProfileForm
        initial={{ ...profile, phone: profile.phone ? formatPhone(profile.phone) : '' }}
      />
      <TaxCard initial={tax} readOnly={!!membership.viewOnly} />
    </>
  );
}
