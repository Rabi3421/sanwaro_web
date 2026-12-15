# Salon onboarding: from sign-up to dashboard

1. **Owner applies** — `/partner/register`. Signs in with their mobile number (OTP), fills the
   5-step form (owner + email, salon + map pin, photos, services + team, UPI + documents) and
   submits. They get an SMS and an email ("We got your application", ref code) and see a status
   page with the timeline.
2. **Sanwaro is told** — every super admin and executive with an email, plus the addresses in
   `ADMIN_ALERT_EMAIL`, get "New salon application: <name>, <city>" with a button to review it.
   The admin sidebar shows how many applications are waiting.
3. **Review** — `/admin/applications` (super admin and executives). Opening one marks it
   "In review". Checklist: call the owner, front photo, map pin, prices, UPI. Decide:
   - **Approve** → the salon goes live, its services are created, the owner becomes OWNER, and
     they get an email with their login ID and a one-time link (48 h) to set a password.
   - **Changes** → the owner gets an email + SMS with your note, edits and resubmits (and you
     get an "updated" alert).
   - **Reject** → the owner gets the reason.
   A failed email never undoes a decision; it shows as "Failed" on the application.
4. **Owner activates** — `/activate/<token>`: sets a password and lands on their dashboard with a
   welcome. If the link expired: "Email me a new link" (`/forgot-password`), or sign in with
   mobile + OTP. On the application page, admins see whether the owner activated and can
   **resend the login email**, fixing a mistyped email at the same time.
5. **Signing in later** — `/login`: mobile + OTP, or email + password. "Forgot your password?"
   sends a 60-minute link (3 per email per hour, 10 per IP per hour; the answer is the same for
   unknown emails).

## Email setup (`/admin/emails` shows what's set up and sends a test)

Sanwaro sends email itself (`src/server/smtp.ts`, no outside service or package): it signs in
to a mailbox you own and hands each message to that mailbox's server, so owners get it from
your address. Without settings, emails are printed to the server log ("Not sent (dev)").

**With your Gmail**
1. Google Account → Security → turn on **2-Step Verification** (needed for app passwords).
2. Google Account → search **App passwords** → create one named "Sanwaro" → copy the
   16 letters.
3. In `.env.local` (and later in the hosting settings):
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=you@gmail.com
   SMTP_PASS=abcd efgh ijkl mnop
   EMAIL_FROM="Sanwaro <you@gmail.com>"
   ```
   `EMAIL_FROM` must be the same Gmail address (or an alias set up in Gmail).
4. Open `/admin/emails` → **Send test**.

Gmail allows about 500 emails a day from one account, plenty for onboarding. Other mailboxes
work the same way: Zoho `smtp.zoho.in` 465, Outlook `smtp.office365.com` 587, or your domain's
mail host. Port 465 is encrypted from the start; 587 upgrades with STARTTLS; a server that
offers neither is refused.

Optional: `EMAIL_REPLY_TO` (where owners' replies go), `ADMIN_ALERT_EMAIL` (comma-separated
extra addresses for new-application alerts), `APP_URL` (the site address used in links — must
be the real https address in production).

If a send fails, `/admin/emails` shows the mail server's own words, e.g. "535 Username and
Password not accepted" = wrong app password or 2-Step Verification off.

Every email is kept in `email_log` (migration 0026); in production one-time links are hidden in
the stored copy. SMS still prints to the log until an Indian DLT provider (e.g. MSG91) is wired
in `src/server/notify.ts`; SMS notices on these steps can't block them.
