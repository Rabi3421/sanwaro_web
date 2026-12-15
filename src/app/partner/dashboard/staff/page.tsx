import { requireMembership } from '@/server/auth/roles';
import { listStaff } from '@/server/staff';
import { formatPhone } from '@/server/phone';
import StaffManager from './StaffManager';

export const metadata = { title: 'Staff' };

export default async function StaffPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/staff');
  const staff = await listStaff(membership.salonId);

  return (
    <StaffManager
      salonName={membership.salonName}
      staff={staff.map((s) => ({
        userId: s.userId,
        name: s.name,
        phone: formatPhone(s.phone),
        role: s.role,
        jobTitle: s.jobTitle,
        email: s.email,
        servesCustomers: s.servesCustomers,
        hasPassword: s.hasPassword,
        invitedAt: s.invitedAt ? s.invitedAt.toISOString() : null,
        commissionPct: s.commissionPct,
        payType: s.payType,
        monthlySalary: s.monthlySalary,
        staffCode: s.staffCode,
        hasPin: s.hasPin,
        removed: !!s.removedAt,
        lastLoginAt: s.lastLoginAt ? s.lastLoginAt.toISOString() : null,
      }))}
    />
  );
}
