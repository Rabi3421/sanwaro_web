import PlansPage from './PlansPage';

export const metadata = { title: 'Packages' };

export default function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  return <PlansPage kind="PACKAGE" searchParams={searchParams} />;
}
