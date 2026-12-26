# Decisions

Newest first. Add a row before building a major design choice. If a decision changes, add a new row
and mark the old one replaced.

| Date | Decision | Reason | By |
|---|---|---|---|
| 2026-12-26 | Transaction pooler on Vercel with one query at a time per connection | Load test: 960 of 960 worked; 773 hung with the default | Phase 1 |
| 2026-12-26 | Limits are counted in Postgres, not a separate service | Works across all copies of the app; nothing more to pay for or run | Phase 1 |
| 2026-12-26 | Error alerts by our own email, no monitoring service yet | Free and enough for the pilot; review before ads | Phase 1 |
| 2026-12-26 | Tests that save data run only on a throwaway database on the same computer | They can't touch real records | Phase 1 |
| 2026-12-26 | Website and app launch together. Pilot of 10-20 salons after that, then ads | Founder's choice; pilot before ads is from the master plan | Founder |
| 2026-12-26 | Login codes by SMS only | Works on every phone. Needs DLT registration before launch | Founder |
| 2026-12-26 | Host on Vercel Pro | Least maintenance; allows commercial use and a 5-minute schedule | Founder |
| 2026-12-26 | The current database becomes development; a new empty one is made for production near launch | It holds sample salons and is used from the founder's computer | Roadmap |
| 2026-12-26 | Trial starts at "Go live", or 14 days after approval at the latest (Phase 4) | Setup shouldn't use up trial days | Roadmap |
| 2026-12-26 | The owner doesn't use a staff seat, even when bookable | Simpler and fairer for small shops. Replaces the blueprint's rule | Roadmap |
| 2026-12-26 | One app, built with Expo SDK 59 once it is stable | React Native 0.89 like the starter; iPhone builds without a Mac | Roadmap |
| 2026-12-26 | The app shows plan status only: no price, purchase or link to buy | Store billing rules. If Apple refuses, owner tools stay on the website for iPhone | Roadmap |
| 2026-12-26 | Live queue: Supabase Realtime signal plus polling | Vercel is a poor fit for long-lived connections | Roadmap |
| 2026-12-26 | Push, in-app and email first; WhatsApp with a monthly cap per salon | 300 visits x 3 messages is about ₹122 a month, more than Basic costs | Roadmap |
| 2026-12-26 | Security updates are applied within Next.js 15 now; version 16 in Phase 1 | Close critical holes without mixing in a major upgrade | Roadmap |
| 2026-12-15 | One salon is one account, with a salon switcher | No shared multi-branch business for now | Founder |
| 2026-12-15 | GST on salon bills is off by default; prices include GST | Many small salons aren't registered | Founder |
| 2026-12-15 | WhatsApp directly through Meta, from one Sanwaro number | No middleman cost | Founder |

"Roadmap" means it was recommended in the roadmap the founder approved on 2026-12-26.

## Still open
| Question | Needed by |
|---|---|
| Final domain, support email, phone, social links | Phase 2 |
| SMS provider | Phase 2 |
| Monthly WhatsApp cap for each plan | Phase 4 |
| GST on Sanwaro's own subscriptions (ask an accountant) | Phase 7 |
| Languages after English: Hindi, Odia or both first | Phase 8 |
