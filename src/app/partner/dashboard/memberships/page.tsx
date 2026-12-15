import PlansPage from '../packages/PlansPage';

export const metadata = { title: 'Memberships' };

export default function MembershipsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  return <PlansPage kind="MEMBERSHIP" searchParams={searchParams} />;
}
