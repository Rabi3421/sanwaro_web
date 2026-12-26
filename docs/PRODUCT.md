# Product: what Sanwaro is

Summary of the founder's two blueprints (December 2026): *Subscription Strategy and Business
Pitch* and *Website and Unified Mobile App Master Plan*. Where `DECISIONS.md` differs, it wins.

## Vision
The salon operating system for everyday India. Salon owners pay for software; customers use it
free, with no booking commission. Owners bring their existing customers through QR codes and links.

**Basic helps a salon operate. Pro helps a salon grow.** Customers get the same booking and queue
experience on both.

**Focus:** small salons that use phone calls, a notebook or an informal queue today. Win on booking,
live queue and simplicity. Price alone is not an advantage, because free products exist.

## Users
| User | Where | Main jobs |
|---|---|---|
| Customer | Website, app | Find, book, join the queue, rebook, review |
| Owner | Website, app | Run the day, team, menu, money, plan |
| Service professional | Website, app | Own schedule, queue, time off, pay |
| Front desk, Manager, Accountant (Pro) | Website, app | Only what their role allows |
| Sanwaro executive | Website (HQ) | Check salon applications |
| Super admin | Website (HQ) only | Salons, plans, payments, support, audit |

One account can be a customer and also work at several salons. Roles come from the server, never
from a choice on screen.

## Plans (per salon location)
| | Trial | Basic | Pro |
|---|---|---|---|
| Price | Free, 30 days, no card | ₹100/month or ₹1,000/year | ₹200/month or ₹2,000/year |
| Booking, queue, walk-ins, calendar, billing, menu, QR | Yes | Yes | Yes |
| Active staff (owner not counted) | 20 | 5, service staff only | 20, all roles |
| Reports and history | All kept | Last 7 days | All kept |
| Packages, memberships, offers, loyalty, review replies, WhatsApp marketing | Yes | No | Yes |

- After a trial or paid term: 3 days of grace, then new bookings, walk-ins and sales pause.
  Existing bookings, records, basic exports, login and renewal keep working.
- Basic to Pro: pay the difference for the days left; starts at once. Pro to Basic: starts at the
  end of the paid term; extra staff are paused, never deleted.
- Paying early keeps unused trial days. No automatic charges without consent.
- Older records are hidden on Basic, not deleted.

Exact limits: `src/lib/plans.ts`. Full rules: `SUBSCRIPTION_PLAN.md`.

## Rules the product must keep
- **Booking:** all channels share one availability check. Two people can never get the same slot.
  Show success only after the server confirms. Booked price and duration are fixed at booking.
- **Queue:** today's waiting list, not a promised time. Appointments keep their reserved time and
  walk-ins fit around them. Order is fair and any priority change is recorded.
- **Privacy:** public screens never show other customers' names or numbers. Location is optional.
  Staff see only what their work needs.
- **Web first:** customers can always book in the browser. The app is an invitation, not a gate.
- **Honesty:** real numbers only. Reminder messages show the salon's real activity and don't claim
  Sanwaro created it.

## Mobile app
One Android and iOS app with separate customer, owner and staff workspaces.

| Workspace | Tabs |
|---|---|
| Customer | Home, Explore, Bookings, Saved, Profile |
| Owner | Dashboard, Bookings, Queue, Staff, More |
| Service professional | Today, Schedule, My queue, Profile |
| Front desk | Dashboard, Bookings, Queue, More |
| Manager | Dashboard, Calendar, Queue, Staff, More |
| Accountant | Overview, Transactions, Reports, Profile |

## Business goals
- Start in Bhubaneswar: 10-20 pilot salons, then 100 active paying salons before expanding.
- Planning figures, not forecasts: ₹140 average monthly income and ₹30 variable cost per salon;
  ₹400 to win one paying salon at 25% trial conversion.
- Then hire one person to run Sanwaro, then start RentPay.

## Not in the first launch
Payroll and commission rules beyond today's pay types, deposits, prepaid wallet, marketplace,
sponsored listings, AI features, UPI AutoPay, separate business app.
