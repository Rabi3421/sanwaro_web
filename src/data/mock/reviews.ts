import type { Booking, Rating, Review } from '@/types/partner';
import { createRandom } from './random';
import { mockServices } from './services';
import { mockStaff } from './staff';

const ratingWeights: Record<Rating, number> = { 5: 62, 4: 26, 3: 8, 2: 3, 1: 1 };
const ratings: Rating[] = [5, 4, 3, 2, 1];

const comments: Record<Rating, string[]> = {
  5: [
    'Loved the result — exactly what I asked for. Very neat and unhurried.',
    'Great experience from booking to finish. The salon was spotless.',
    '{staff} really listened and suggested something that suits me.',
    'On time, friendly team and fair pricing. Will definitely be back.',
    'Really relaxing visit. Booking through the app took less than a minute.',
    'Best {service} I have had in a long time. Thank you {staff}!',
  ],
  4: [
    'Good service and a nice ambience. Had to wait about 10 minutes.',
    'Happy with my {service}. Slightly pricey but worth it.',
    'Very professional team. Parking nearby is a little tricky.',
    '{staff} did a lovely job. Would have liked a few more styling tips.',
  ],
  3: [
    'Decent {service}, but it felt a bit rushed at the end.',
    'Okay experience. The result was fine, not exceptional.',
  ],
  2: ['Waited almost 25 minutes past my slot time before we started.'],
  1: ['My appointment was delayed and nobody updated me about it.'],
};

const thankYouReplies = [
  'Thank you so much! See you again soon.',
  "Thanks for the kind words — we'll pass this on to {staff}.",
  'So glad you enjoyed it. Thank you for choosing us!',
];

const recoveryReplies = [
  "We're sorry about the wait. We've changed how we schedule back-to-back appointments — we'd love another chance.",
  "Thank you for the honest feedback. We've shared it with the team and will do better.",
];

/** Reviews for a share of completed bookings in the last 60 days, newest first. */
export function generateReviews(bookings: Booking[]): Review[] {
  const rng = createRandom(0x7e11ed);
  const reviews: Review[] = [];

  for (const booking of bookings) {
    if (booking.status !== 'completed' || booking.dayOffset < -60) continue;
    if (!rng.chance(0.12)) continue;

    const service = mockServices.find((s) => s.id === booking.serviceId);
    const staff = mockStaff.find((s) => s.id === booking.staffId);
    const fill = (text: string) =>
      text
        .replace('{service}', service?.name ?? 'service')
        .replace('{staff}', staff?.name.split(' ')[0] ?? 'the team');

    const rating = rng.weighted(ratings, (r) => ratingWeights[r]);
    const dayOffset = Math.min(-1, booking.dayOffset + rng.int(0, 2));
    const wantsReply = rng.chance(rating >= 4 ? 0.45 : 0.9);

    reviews.push({
      id: `rv-${booking.id.slice(3)}`,
      bookingId: booking.id,
      customerId: booking.customerId,
      serviceId: booking.serviceId,
      staffId: booking.staffId,
      rating,
      comment: fill(rng.pick(comments[rating])),
      dayOffset,
      reply: wantsReply
        ? {
            text: fill(rng.pick(rating >= 4 ? thankYouReplies : recoveryReplies)),
            dayOffset: Math.min(0, dayOffset + 1),
          }
        : undefined,
    });
  }

  return reviews.sort((a, b) => b.dayOffset - a.dayOffset);
}
