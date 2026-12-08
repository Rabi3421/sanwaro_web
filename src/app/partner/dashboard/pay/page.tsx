import { requireMembership } from '@/server/auth/roles';
import { getPayroll, getStaffPay } from '@/server/pay';
import { parseMonth } from '@/lib/pay';
import PayBoard from './PayBoard';

export const metadata = { title: 'Staff pay' };

export default async function StaffPayPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; staff?: string }>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/pay');
  const sp = await searchParams;
  const month = parseMonth(sp.month);
  const staffId = sp.staff && /^[0-9a-f-]{36}$/i.test(sp.staff) ? sp.staff : null;

  const [payroll, detail] = await Promise.all([
    getPayroll(membership.salonId, month),
    staffId ? getStaffPay(membership.salonId, staffId, month) : null,
  ]);

  return <PayBoard key={`${month}-${staffId}`} payroll={payroll} detail={detail} />;
}
