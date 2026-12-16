import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { listHoldings, listPlans, planServices, type HoldingFilter } from '@/server/packages';
import { PLAN_WORDS, type PlanKind } from '@/lib/packages';
import PlansManager from './PlansManager';

const FILTERS: HoldingFilter[] = ['active', 'expired', 'used', 'all'];

/** Packages and Memberships share one page; only the kind differs. */
export default async function PlansPage({
  kind,
  searchParams,
}: {
  kind: PlanKind;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], PLAN_WORDS[kind].path);
  if (!(await getEntitlements(membership.salonId)).pro)
    return <ProLock feature={kind === 'PACKAGE' ? 'packages' : 'memberships'} />;
  const sp = await searchParams;
  const tab = sp.tab === 'clients' ? 'clients' : 'plans';
  const filter = FILTERS.find((f) => f === sp.status) ?? 'active';
  const q = (sp.q ?? '').trim().slice(0, 40);
  const [plans, services, holdings] = await Promise.all([
    listPlans(membership.salonId, kind),
    planServices(membership.salonId),
    listHoldings(membership.salonId, kind, filter, tab === 'clients' ? q : ''),
  ]);
  return (
    <PlansManager
      kind={kind}
      tab={tab}
      filter={filter}
      q={q}
      plans={plans}
      services={services}
      holdings={holdings.rows}
      counts={holdings.counts}
      readOnly={!!membership.viewOnly}
    />
  );
}
