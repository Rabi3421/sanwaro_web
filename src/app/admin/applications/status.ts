import type { BadgeTone } from '@/components/ui/Badge';
import type { ApplicationStatus } from '@/lib/onboarding';

export const statusTone: Record<ApplicationStatus, BadgeTone> = {
  DRAFT: 'outline',
  SUBMITTED: 'primary',
  IN_REVIEW: 'warning',
  CHANGES_NEEDED: 'gold',
  APPROVED: 'success',
  REJECTED: 'danger',
};
