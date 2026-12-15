# Salon admin (owner dashboard) — research and build plan

Source: 24 screenshots of a competitor's "Salon Admin" demo (Salon Management Software for India,
`dashboard-demo.my-saloon.com`). We copy the **feature set and page structure**, not the look:
everything is built in Sanwaro's own design (terracotta `#B56F4A`, cream, Fraunces + DM Sans,
`src/components/ui`). The area lives at `/partner/dashboard/*` and is for the salon OWNER.

## 1. What the reference product has, page by page

| Area | Page | What it does |
| --- | --- | --- |
| Shell | Sidebar + top bar | Collapsible sidebar with groups (Catalog, Marketing, WhatsApp, Team & Locations expand). Top bar: collapse button, **location switcher**, language switcher, notifications bell with count, user chip. |
| Business Summary | `/summary` | From/To date range. KPI cards: **Net revenue** (+ gross), **Paid** (+ outstanding), **Appointments** (+ % completed), **No-show rate** (+ count). Net revenue trend and Collections trend (last 6 months, latest value, % vs previous). **Top services** (revenue · bookings). **Stylist performance** (revenue · appts · commission). **Payment mix** donut (cash / online / loyalty points). |
| Appointments | `/appointments` | List / Day / Week views, "+ Book". Tiles: today, this week, active (confirmed), cancelled. Quick filters All / Today / Tomorrow / Next 7 days / Upcoming, From/To, status. |
| POS | `/pos` | Modes: **Walk-in, Settle appointment, Book & collect, Sell only**. Customer search, New walk-in, Guest. Catalog tabs **Services / Products / Packages / Memberships** + search; cards show price, strike-through MRP, duration or stock, GST rate. Cart: qty ±, price, discount, **stylist per line**, GST per line. Tip presets (20/50/100). **Split payments**: Cash / UPI-Card / WhatsApp pay link, add more lines, partial payment leaves a balance. "Save bill" / "Checkout". |
| Billing | `/billing` | Invoice list (INV-YYYYMM-NNNNN), tiles All / Paid / Due, search by name, phone, invoice no, From/To, status, **Export CSV**. Row actions View / **Pay** (for partial) / Refund / Delete. Invoice modal: lines (qty, unit, tax, total), GST-inclusive totals, tip, payments list, PDF, Print, Send to customer, Refund. |
| Home Service | `/home-service` | At-home bookings (services flagged "Home", travel fee line on invoice). |
| Catalog | Services | **Category tree** (category → sub-category, image, counts). Service cards with photo, duration, price, MRP + % off badge, "Home" badge, per-service commission %. Grid/list toggle. |
| | Products | Inventory: SKU, brand, type (Retail / Professional use), price, stock + unit, **reorder level** alert ("1 product at or below the reorder level", reorder list), categories, CSV export. |
| | Packages | Prepaid bundles (e.g. 4× beard trim + 2× haircut, ₹1999, 90-day validity, sessions). **Customer holdings** with sessions used / left, expired. Sell button. |
| | Memberships | Tiers (Silver/Gold/Platinum): price, % off services, % off products, free services per cycle, validity, auto-renew, priority booking. Customer memberships active / expired. |
| Marketing | Offers | Promo codes: title, linked item, discount (% / flat / free item), valid period, status, active/expired tabs. |
| | Loyalty points | Program on/off, points per ₹, redemption value (N points = ₹1), expiry days, expiry reminders. Totals + per-customer earned / redeemed / expiring. |
| | Reviews | Review list with stylist + rating + date filters, **reply** to review. |
| | App banners | Banners for the customer app home, ordering, live/scheduled/hidden, deep-link target. |
| | Blog | Posts for the salon's page. |
| WhatsApp | Account, Templates, Campaign, Recurring campaigns, Chatbot (buttons / AI), AI wallet, Chatbot flow, Inbox | WhatsApp Business API (Meta WABA) integration, bulk campaigns, AI reply bot, shared inbox. |
| Clients | `/customers` | KPIs: customers, **avg lifetime value**, **repeat rate**, **at risk**. **Segments**: New, Regular, VIP, At risk, Lapsed, One-and-done, No-show risk, Membership upsell. All / Active / Blacklisted, sort, filters, groups, import/export CSV. |
| Team & Locations | Staff, Locations | Staff management and **multiple branches**. |
| Other | Report, Subscription, Notifications, Settings, Support | Downloadable reports, Sanwaro plan billing, in-app notifications. |

## 2. What Sanwaro already has (as of 2026-12-15)

| Reference feature | Sanwaro today | Gap |
| --- | --- | --- |
| Business Summary | Overview (today tiles) + Analytics (range, daily revenue, modes, top services, stylists, hours) | Combine into one Summary: 6-month trends, no-show rate, commission per stylist, payment mix donut. **Phase 1** |
| Appointments | Bookings list, Day/Week calendar, + Book, check-in / move / cancel / no-show (Phase 3) | Reminders by WhatsApp: Phase 5 |
| POS | Bill dialog on a queue visit only (services, one discount, one payment mode) | Whole POS. Needs bill lines not tied to a visit, products, split/partial payments, tip, GST. **Phase 2** |
| Billing | Bills exist (no list page), receipts `/r/<code>`, owner void | **Billing list + invoice view + CSV. Phase 1.** Pay balance / refund come with Phase 2 |
| Catalog → Services | Flat menu with category text, hide/delete | Category tree with images, photos, MRP/offer price, per-service commission, home flag. Phase 3 |
| Products / Packages / Memberships | Products with stock (Phase 3); packages and memberships (Phase 4) | Gift cards, prepaid wallet later |
| Offers / Loyalty / Reviews | Offers, promo codes, loyalty points, reviews + replies (Phase 4) | Review moderation later |
| Clients | Segments, LTV, repeat rate, block, import/export (Phase 3) | Groups/tags, campaigns: Phase 5 |
| Staff | Done (roles, PIN, pay types, payroll) | Per-service commission later |
| Locations | One salon per membership; `/choose` to switch | Location switcher in the top bar (Phase 1, uses existing memberships). Real multi-branch "business" later |
| WhatsApp | Templates, campaigns, automatic messages, log (Phase 5, test mode until Meta keys are set) | Inbox, chatbot |
| Home service, banners, blog, subscription | — | Phase 5 |

## 3. Build phases

**Phase 1 — shell, summary, billing (done 2026-12-15)**
1. New dashboard shell: collapsible sidebar with expandable groups in the reference's order; top
   bar with salon (location) switcher, notifications bell, user menu. Unbuilt pages show "Soon".
2. Business Summary at `/partner/dashboard` with From/To range: net revenue (gross, discounts),
   collected, appointments (% completed), no-show rate, 6-month revenue + visits trends, top
   services, stylist performance with commission, payment mix. Keeps the getting-started card.
3. Billing at `/partner/dashboard/billing`: tiles, search, date range, status (paid / void),
   table, invoice drawer (lines, stylist, payment, receipt link, print), CSV export.

**Phase 2 — POS and money model (done 2026-12-15, migration 0016)**
- `bill_items` (service / product / package / membership lines with qty, unit price, discount,
  stylist, tax rate) so a bill no longer needs a visit; `bill_payments` (mode, amount, ref) for
  split and partial payments → status PAID / PARTIAL / DUE; `tip`; refunds as negative payments.
- Salon tax settings: GST registered? GSTIN, prices inclusive/exclusive, default rate. Many small
  salons are not registered, so GST is **off by default**.
- POS page with the four modes, cart, stylist per line, split payment; "Pay balance" on Billing.
- Built: Walk-in, Settle visit, Sell only (Book & collect later). Catalog tabs Services and
  "Other item" (typed-in product); Products / Packages / Memberships tabs wait for Phase 3–4.
  `createSale` in `src/server/pos.ts` makes every bill, including the queue's bill dialog.
  Reports (summary, analytics, staff pay, queue takings, billing) read `bill_items` and
  `bill_payments`. Refunds are not built yet: void a bill and settle the money by hand.

**Phase 3 — catalog and clients**
- Products + stock (done 2026-12-15, migration 0017): `products` (brand, SKU, category, type
  Retail / Salon use / Both, unit, price, MRP, cost, reorder level) and `stock_moves` (opening,
  received, sold, used, damaged, count, returned), each with the stock after it. Products page
  with tiles (products, low, out, stock value), low-stock alert, filters, stock drawer with
  history, CSV and reorder-list CSV. POS Products tab: stock shown, can't sell more than in
  stock; salon-use items aren't sold. Voiding a bill puts its products back.
- Service catalog (done 2026-12-15, migration 0018): each salon has its own categories with one
  level of sub-categories, a photo and an order; every category carries the Sanwaro type used by
  the app (services copy it, so public pages keep working). Services have a photo, MRP (struck
  through, % off) and their own commission: the stylist's usual %, an own %, or a flat ₹ per
  service. Only stylists on commission pay earn it; a flat amount never exceeds the line.
  Services page: category tree + grid/list. POS and the public salon page show the salon's
  categories, photos and MRP. Old seed type names were moved to today's list.
- Client segments (done 2026-12-15, migration 0019): worked out live from visits (finished
  appointments + counter sales) and bills. One stage each (New, Regular, At risk, Lapsed, One
  visit only, No visits yet) plus VIP (3+ visits, top 10% spend) and No-show risk flags; rules in
  `src/lib/clients.ts`. KPIs: clients, average lifetime value, repeat rate, at risk. Block with a
  reason (refuses online booking, flagged at POS), CSV import (name / mobile / notes, 5,000 rows,
  existing clients keep their details) and CSV export of any segment. Client panel shows stage,
  lifetime spend incl. product sales, visit gap, and a "we miss you" WhatsApp for at-risk clients.
- Calendar Day / Week + "+ Book" (done 2026-12-15, no migration): click an empty time or "+ Book"
  to book a client who phoned (new or existing, services, stylist or any, free times only,
  today up to 90 days ahead, SMS to the client; source PHONE, status CONFIRMED). Click a booking
  to check the client in (joins today's queue with a token, keeping their stylist), move it,
  cancel it (optional SMS) or mark a no-show once its time has started. Week view filters by
  stylist. Online and desk bookings share the same free-time rules and the database's
  no-double-booking constraint. Phase 3 is complete.

**Phase 4 — retention**: packages (holdings, sessions), memberships (benefits applied in POS),
offers/promo codes, loyalty points, reviews with replies.
- Packages and memberships (done 2026-12-15, migration 0020). `packages` + `package_items` are
  the plans; selling one (a PACKAGE bill line, client with a phone required) creates a `holding`
  that copies the plan's price, sessions, discounts and expiry, so editing a plan never changes
  what was sold. A service line can use a session (`redemptions`, line total ₹0, stylist still
  earns commission on the session's value) or the member % (services / products). The POS loads
  the client's wallet and applies the best benefit per line; the owner can switch it. Voiding the
  bill gives sessions back / cancels the holdings it sold (refused while a sold package's sessions
  are used on another live bill). Pages `/partner/dashboard/packages` and `/memberships`: plans
  (create, edit, hide, delete if never sold) and a Clients tab (active / expired / used up). The
  client panel lists holdings. Not built: extending or cancelling a holding by hand, priority
  booking only shows as a label, expiry reminders (Phase 5 WhatsApp).
- Offers and promo codes (done 2026-12-15, migration 0021). `offers` (+ `offer_services`): % off
  with an optional cap or flat ₹ off; whole bill / services / products / chosen services; minimum
  bill; start and end dates; total and per-client limits; new clients only; "show on my page".
  One offer per bill: createSale locks the offer, checks it (`checkOffer` in src/server/offers.ts)
  and splits the discount over the eligible lines after member discounts (`splitOffer` in
  src/lib/offers.ts, also used for the POS preview), never on packages. Bills keep the offer's
  name, code and amount; lines keep their share (`bill_items.offer_discount`). Uses are counted
  from non-void bills, so voiding gives a use back. Page `/partner/dashboard/offers` (coupon
  cards, states Live / Scheduled / Paused / Ended / Used up, copy code, WhatsApp share); POS
  promo code box; offer on receipt, billing drawer and CSV; live "show online" offers on
  `/s/[slug]`. Not built: applying codes to online bookings, auto-applied offers.
- Loyalty points (done 2026-12-15, migration 0022). 1 point = ₹1. `loyalty_settings` per salon
  (off by default): points per ₹100 billed, fewest points to use, most % of a bill, lapse after N
  months without activity, welcome bonus on a client's first bill. Every change is a row in
  `loyalty_moves` (EARN / REDEEM / BONUS / ADJUST / EXPIRE / REVERSE); lapsed points are written
  off as EXPIRE the next time the client is touched. createSale locks the client, spends points
  after the offer (split over lines, `bill_items.points_discount`) and earns on the bill total
  (tip not counted); clients need a mobile number. Voiding adds one REVERSE row. Page
  `/partner/dashboard/loyalty` (rules, totals, clients with points, activity); POS points box and
  earn preview; client panel balance + adjust with a reason; receipt shows points used/earned.
  Not built: telling clients their balance by SMS/WhatsApp (Phase 5), points in the customer app.
- Reviews and replies (done 2026-12-15, migration 0023). There were no reviews before. A client
  rates a visit (1–5 stars + comment) from the receipt link `/r/<code>`: one review per bill,
  changeable, within 60 days, not on void bills; the WhatsApp receipt messages now invite it.
  The stylist who earned most on the bill is stored for per-stylist ratings. Page
  `/partner/dashboard/reviews`: average, star breakdown, reply rate, by stylist, filters (needs a
  reply, 1–3, 4–5), reply with suggested wording, edit or remove a reply. Owners can't hide or
  delete reviews. `/s/[slug]` shows the rating under the name and a Reviews section (first name +
  initial) with the salon's replies. Phase 4 complete. Not built: reviewing from the customer's
  /bookings page, admin moderation of abusive reviews, rating in search results.

**Phase 5 — growth**: WhatsApp (templates, campaigns, inbox, bot), home service, app banners,
reports downloads, notifications, Sanwaro subscription, Hindi UI.
- WhatsApp templates + campaigns (done 2026-12-15, migration 0024). Meta Cloud API from one
  Sanwaro business number for every salon (`src/server/whatsapp.ts`: send, queue, webhook;
  `src/server/wa.ts`: templates, campaigns, automations, dispatcher). Without `META_WA_TOKEN` +
  `META_WA_PHONE_NUMBER_ID` it runs in **test mode**: messages are logged (`[dev WHATSAPP]`) and
  marked sent, and submitted templates are approved at once.
  - Pages under `/partner/dashboard/whatsapp`: Overview (30-day sent/delivered/read/failed,
    rough Meta charges, opt-outs, message log), Templates (editor with field chips and preview,
    starters, send for review, copy, ready-made ones), Campaigns (segment from Clients, live
    count + cost, send now or schedule up to 30 days, progress, stop/cancel, per-campaign log),
    Automatic messages (on/off, all off by default). Client panel: WhatsApp on/off per client.
  - Automatic: booking confirmed (online, or by phone when "notify" is ticked), reminder ~3 h
    before (bookings made earlier than that), receipt after every bill (with the rating link),
    package/membership ending in ≤7 days, "we miss you" when a regular turned at-risk in the
    last 2 weeks (10 am–7 pm only). Each is sent once (`wa_messages.dedupe_key`).
  - Replies STOP/START opt a client out/in (every salon with that number); owners can stop
    messages for a client but can't override a STOP. Opted-out and blocked clients are skipped
    when queuing and again at send time.
  - **To go live**: (1) in Meta Business, create the WABA + number and a system-user token; set
    `META_WA_TOKEN`, `META_WA_PHONE_NUMBER_ID`, `META_WA_WABA_ID`, `META_WA_APP_SECRET`,
    `META_WA_VERIFY_TOKEN` (and `META_WA_DISPLAY_NUMBER`); (2) create the 5 built-in templates
    in Meta with exactly these names, English: `sanwaro_booking_confirmed`,
    `sanwaro_booking_reminder`, `sanwaro_receipt`, `sanwaro_plan_expiry` (Utility),
    `sanwaro_win_back` (Marketing) — bodies are in migration 0024, `{field}` → `{{n}}` in order;
    (3) webhook URL `/api/whatsapp/webhook` subscribed to `messages` and
    `message_template_status_update`; (4) a scheduler calling `/api/whatsapp/dispatch` every
    5 minutes with `Authorization: Bearer $CRON_SECRET` (scheduled campaigns, reminders,
    expiry, win-back, and sending anything still queued).
  - Not built: chatbot, recurring campaigns, media/buttons in templates, per-salon numbers,
    billing salons for message costs, Meta's daily send limits (a new number can reach 250
    people a day until verified).
- WhatsApp inbox (done 2026-12-15, migration 0025). Clients' messages come in by the webhook and
  are stored in `wa_messages` (direction IN, status RECEIVED) next to what the salon sent;
  `wa_threads` keeps one conversation per salon + number (unread, last message, done).
  `src/server/inbox.ts`.
  - Routing on the shared number: the salon whose message the client quoted, else the salon
    last in touch with that number, else the salon where they last paid a bill. Numbers no
    salon knows are logged and dropped.
  - `/partner/dashboard/whatsapp/inbox`: Open / Unread / Done, search by name or number, chat
    with day dividers, ticks (sent / delivered / read / failed), who replied, which campaign or
    automatic message it was, photos / voice / video / files through
    `/api/whatsapp/media/[id]` (owner only; anything not playable downloads). Refreshes every
    8 s. Quick replies incl. the booking link. Opening a chat clears unread and sends Meta a
    read receipt. Unread count on the Inbox tab.
  - Meta's 24-hour rule: free text only within 24 h of the client's last message; otherwise
    an approved template (own or "We miss you"), never to a client who sent STOP. Replies
    and template sends are recorded as REPLY / CHAT_TEMPLATE; replies don't count in the
    Overview cost (service messages are free).
  - Client panel: "Message on WhatsApp" opens or starts the chat.
  - Not built: staff/reception access to the inbox, assigning chats, sending photos, saved
    replies per salon, booking from inside the chat, a sidebar badge.

## 4. Decisions
- Decided 2026-12-15: one salon = one account, with the top-bar switcher (no shared multi-branch
  business for now).
- Decided 2026-12-15: GST is off by default; the owner turns it on in Business profile with a
  GSTIN and one rate. Prices are GST-inclusive.
- Decided 2026-12-15: WhatsApp through Meta Cloud API directly, from one Sanwaro number.
