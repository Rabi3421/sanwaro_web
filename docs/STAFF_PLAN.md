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
   dashboard shell with Today, Bookings, Clients (+ notes), My pay, Profile. ← building now
2. Front desk works fully from the staff dashboard: + Book / move / cancel, check-in, billing (POS).
3. Time off (staff request, owner approves, no bookings on those days) and per-person working
   hours.
