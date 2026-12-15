# Salon team: adding staff, credentials and the staff dashboard

## The flow
1. **Owner adds a team member** (Team page): name, mobile (their account), email, **job title**
   (Barber, Hair stylist, Beautician, Makeup artist, Nail technician, Spa therapist, Massage
   therapist, Receptionist, Manager, Helper, Trainee, or their own), **access** — *Front desk*
   (queue, all bookings, all clients) or *Own work* (their customers only) — whether they **take
   customers** (bookable, on the queue), and pay. A Staff ID + 6-digit PIN is shown to the owner
   once (backup login).
2. **Credential email from the salon**: sent as “<Salon> via Sanwaro”, replies go to the salon’s
   email (Business profile) or the owner’s. It has their login ID (email), Staff ID and a one-time
   link (48 h) to set their password. Passwords and PINs are never emailed. SMS as before.
3. **They set a password** (`/activate/<token>`) and land on the staff dashboard. Later they sign
   in with email + password, mobile + OTP, or Staff ID + PIN; “Forgot password” works.
4. **Staff dashboard** (`/staff`): Today (own queue + today’s bookings; the queue board for the
   front desk), Bookings (upcoming), Clients (history + team notes; phone numbers masked for
   own-work staff), My pay, Profile (email, password, phone).
5. **Owner manages them**: invite status (not signed in yet / last sign-in), resend invite, change
   email, new PIN, change title/access/pay, remove (access ends at once, history stays).

Safety: an owner can attach an email only to an account that has never been used (no password,
never signed in, no other salon). Someone who already has a Sanwaro login keeps their own email;
they get a notice and add or change their email themselves in Profile. Otherwise an owner could
take over a customer’s account by typing their mobile number.

## Phases
1. Job titles, email + credential email, invite status / resend, activation for staff, staff
   dashboard shell with Today, Bookings, Clients (+ notes), My pay, Profile. Done 2026-12-15.
2. Front desk works fully from the staff dashboard. Done 2026-12-15 (migration 0028):
   - **Calendar** tab (`/staff/calendar`): the owner's calendar (day/week, + Book for phone
     clients, move, check in to the queue, cancel, no-show), linking to staff pages.
   - **Billing** tab (`/staff/billing`): the owner's POS (walk-in, settle a visit, counter sale,
     packages and memberships, offers, points, split payments).
   - **Prices**: unless the owner turns on “Team can change prices and give discounts” (Team
     page), anyone but the owner bills at menu prices with no typed discount — checked on the
     server in `createSale`, so the queue’s quick bill follows it too. Offers, promo codes,
     plan benefits and points still apply; a booked visit is billed at its booked price;
     typed-in items can be priced. Voiding a bill stays owner-only.
   - Not yet: collecting a balance on an old bill from the staff dashboard, the bills list
     for the desk, stylists booking their own clients.
3. Time off and working hours. Done 2026-12-15 (migration 0029, `src/server/schedule.ts`):
   - **Hours**: by default a member works whenever the salon is open; the owner can give them
     their own days and times (Team → Time off & hours → Edit).
   - **Time off**: whole days or part of one day, with a reason (leave, sick, personal, other).
     Staff ask from their Time off tab (owner emailed, approve/decline with a note, staff
     emailed); the owner can add it directly; either can cancel before it ends.
   - **Effect**: out-of-hours and approved time off are “off blocks” added to `busyOn`, so
     online booking, desk booking and moving bookings skip them (and they don’t count as load
     when sharing “any stylist”). Approving or adding lists bookings already in that time for
     the owner to move. The queue shows who is away (“Sick · off today”, “Leave · back 2 pm”),
     won’t take a walk-in for someone off for the day and leaves them out of wait estimates.
     The calendar stripes off-time in each person’s column.
   - Not yet: leave balances / allowances, recurring breaks (lunch), shift swaps.
