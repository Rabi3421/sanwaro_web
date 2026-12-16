import { requireMembership } from '@/server/auth/roles';
import { listStaff, teamAllowance } from '@/server/staff';
import { formatPhone } from '@/server/phone';
import { sql } from '@/server/db';
import StaffManager from './StaffManager';
import BasicTeamPicker from './BasicTeamPicker';

export const metadata = { title: 'Staff' };

export default async function StaffPage() {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/staff');
  const [staff, [rules], allowance] = await Promise.all([
    listStaff(membership.salonId),
    sql<
      { allowed: boolean }[]
    >`select team_can_discount as allowed from salons where id = ${membership.salonId}`,
    teamAllowance(membership.salonId),
  ]);

  // On Basic with more people than it allows: let the owner choose who keeps working.
  const team = staff.filter((s) => !s.removedAt && (s.active || s.planPaused));
  const picker =
    !allowance.pro && team.some((s) => s.planPaused || s.role === 'RECEPTION') ? (
      <BasicTeamPicker
        max={allowance.max}
        rows={team.map((s) => ({
          userId: s.userId,
          name: s.name,
          jobTitle: s.jobTitle,
          role: s.role as 'STAFF' | 'RECEPTION',
          working: s.active,
        }))}
      />
    ) : null;

  return (
    <StaffManager
      planPicker={picker}
      salonName={membership.salonName}
      allowance={allowance}
      teamCanDiscount={!!rules?.allowed}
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
        planPaused: s.planPaused,
        lastLoginAt: s.lastLoginAt ? s.lastLoginAt.toISOString() : null,
      }))}
    />
  );
}
