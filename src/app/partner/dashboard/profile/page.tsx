import { notFound } from 'next/navigation';
import { requireMembership } from '@/server/auth/roles';
import { getSalonProfile } from '@/server/salon-profile';
import { formatPhone } from '@/server/phone';
import ProfileForm from './ProfileForm';

export const metadata = { title: 'Business profile' };

export default async function ProfilePage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/profile');
  const profile = await getSalonProfile(membership.salonId);
  if (!profile) notFound();
  return (
    <ProfileForm initial={{ ...profile, phone: profile.phone ? formatPhone(profile.phone) : '' }} />
  );
}
