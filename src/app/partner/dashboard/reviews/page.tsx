import ProLock from '@/components/plan/ProLock';
import { getEntitlements } from '@/server/entitlements';
import { requireMembership } from '@/server/auth/roles';
import { listReviews, reviewSummary, type ReviewFilter } from '@/server/reviews';
import ReviewsBoard from './ReviewsBoard';

export const metadata = { title: 'Reviews' };

const FILTERS: ReviewFilter[] = ['all', 'unreplied', 'low', 'high'];

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { membership } = await requireMembership(['OWNER'], '/partner/dashboard/reviews');
  if (!(await getEntitlements(membership.salonId)).pro) return <ProLock feature={'reviews'} />;
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f === sp.show) ?? 'all';
  const [summary, reviews] = await Promise.all([
    reviewSummary(membership.salonId),
    listReviews(membership.salonId, filter),
  ]);
  return (
    <ReviewsBoard
      summary={summary}
      reviews={reviews}
      filter={filter}
      salonName={membership.salonName}
      salonSlug={membership.salonSlug}
      readOnly={!!membership.viewOnly}
    />
  );
}
