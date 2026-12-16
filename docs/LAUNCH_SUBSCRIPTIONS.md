# Launching subscriptions: checklist

Everything in the code is done and tested (`npm run test:plans`). What's left needs your
accounts. Work top to bottom; each step says how to check it worked.

## 1. Try it with Razorpay test keys (on your computer)

1. Razorpay Dashboard → **Test mode** → Account & Settings → API Keys → Generate test key.
2. In `web/.env.local` add `RAZORPAY_KEY_ID=rzp_test_…` and `RAZORPAY_KEY_SECRET=…`, then
   restart the dev server.
3. Sign in as a salon owner → **Plan & billing**. You should see a yellow “Test mode” note.
4. Click through these, paying with UPI ID `success@razorpay`:

   | Try                                    | Expect                                                                                     |
   | -------------------------------------- | ------------------------------------------------------------------------------------------ |
   | Choose Pro, monthly, during the trial  | “Payment received”; plan starts when the trial ends; receipt under Payments; receipt email |
   | Choose Pro again                       | “Renew Pro”; paid-until moves 30 days later                                                |
   | Pay with `failure@razorpay`            | “Payment didn’t go through”, nothing changes                                               |
   | Close the Razorpay window              | Nothing changes, button works again                                                        |
   | Open the receipt, print or save as PDF | Page shows “Test payment”                                                                  |
   | Admin → Plans & payments               | The payments are listed, marked “Test”                                                     |

   Note: in test mode, cancelling a UPI payment counts as a success (Razorpay’s rule).

5. To try Basic, upgrades and moving down, use **Admin → salon → Give free time** to put a test
   salon on Basic first, then use Plan & billing as the owner.

Important: `.env.local` points at the **production database**, so these test payments change
that salon’s real plan dates. Use a test salon, or set up a separate development database
first (recommended before real money).

## 2. Settings on the live site (hosting)

Add these environment variables where the site is hosted (names only here; never put the
values in git or chat):

| Name                                                  | What                                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`              | Test keys first; live keys (`rzp_live_…`) at launch                         |
| `RAZORPAY_WEBHOOK_SECRET`                             | A long random string you make up, also typed into Razorpay (step 4)         |
| `CRON_SECRET`                                         | A long random string; the scheduler sends it (step 3)                       |
| `APP_URL`                                             | The site’s address, e.g. `https://sanwaro.in` (used in emails and receipts) |
| `SMTP_*`, `EMAIL_FROM`, `DATABASE_URL`, `AUTH_SECRET` | Same as today                                                               |

On the live site, test keys are ignored on purpose (so nobody gets a plan for fake money). To try
test mode on the live site, also set `RAZORPAY_ALLOW_TEST=1`, and remove it before launch.

## 3. Scheduler (reminder emails, plan switches, WhatsApp)

Have your host call this every 5 minutes:

```
GET https://<your site>/api/whatsapp/dispatch
Authorization: Bearer <CRON_SECRET>
```

Check: the response is JSON with a `plans` part (`checked`, `notices`, `emails`). Without the
scheduler, plans still end and switch on time (pages work it out), but no reminder emails are
sent.

## 4. Razorpay webhook

Razorpay Dashboard → Webhooks → Add (once in Test mode, again in Live mode):

- URL: `https://<your site>/api/razorpay/webhook` (must be a public https address; localhost
  and tunnels like ngrok aren’t accepted)
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`
- Events: `payment.captured`, `payment.failed`, `payment.authorized`, `order.paid`

Check: make a test payment and close the browser tab straight after paying. The payment still
shows on Plan & billing a moment later (the webhook applied it). In the Razorpay webhook log the
deliveries show 200.

Also check Account & Settings → **Payment capture** is on automatic (Razorpay’s default).

## 5. Going live

1. Finish Razorpay KYC; generate **live** keys.
2. Replace the keys on the host with the live ones; add the live-mode webhook (step 4).
3. Make sure `RAZORPAY_ALLOW_TEST` is not set.
4. Pay for one real month on your own test salon, then refund it from the Razorpay dashboard
   and record the refund in Admin → salon → Plan payments.
5. Watch Admin → Plans & payments for the first days (payments that need a look, failed
   payments).

Switching payments off in an emergency: remove `RAZORPAY_KEY_ID`. Plans, trials and everything
already paid keep working; the plan page just says online payment isn’t switched on.

## What the review checked

- The price always comes from the server; the browser only says which plan.
- A payment counts only after Razorpay’s signature is checked **and** Razorpay confirms the
  payment and amount. A wrong amount is held for review, never applied.
- Browser and webhook can both report a payment, in any order, more than once: it is applied
  once. A late or repeated event changes nothing.
- The webhook answers quickly; emails go out after the reply.
- Only the owner can pay or see receipts; only a super admin (with two-step sign-in) can change
  plans, and every change needs a reason and is kept in the audit log.
- Keys and secrets are only read on the server; `.env.local` is not in git.

Worth doing separately: `productionBrowserSourceMaps: true` in `next.config.mjs` publishes the
readable source of the browser code. Turning it off is safer unless you need it for debugging.
