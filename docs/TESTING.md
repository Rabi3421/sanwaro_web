# Testing

## Which database?
`npm test` only accepts a Postgres on the same computer. It creates databases named
`sanwaro_test_…` and drops them afterwards. It never reads `.env.local`. Migrations and other scripts
do use `.env.local`, so check which database that is first.

## Automated checks
| Check | Command |
|---|---|
| Types, lint, build | `npm run type-check`, `npm run lint`, `npm run build` |
| All tests | `npm run build`, then `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm test` |
| Some tests | `npm test booking billing` |
| Security advisories | `npm audit` |

GitHub runs all of these on every push (`.github/workflows/checks.yml`). Each test file gets its own
copy of a database built from `db/migrations` plus made-up salons (`tests/fixtures.mjs`).

| Test | Proves |
|---|---|
| `schema` | Every table has row security |
| `login` | Limits hold when requests arrive together |
| `booking`, `billing` | One slot, one booking; one visit, one bill; correct totals, stock and tax |
| `isolation` | One salon can't change or read another's records. **Add each new salon function here** |
| `pages` | The real site as 9 kinds of visitor: pages, files, headers, scheduler |
| `actions` | Every server action checks who is asking |
| `alerts` | Error emails carry no personal details |
| `subscription-*` | Trial, limits, payments, lifecycle, HQ controls |

**On the founder's Windows computer** the PostGIS add-on is blocked by Windows, so tests use a small
stand-in (`tests/postgis-standin.sql`). It is never used on GitHub.

**Not covered:** loyalty, packages, pay and reports beyond isolation; real SMS, WhatsApp and Razorpay.

## By hand
These save real records, so ask first and use names starting with "Test".

1. **Owner:** apply, get approved, set a password, add a service and a staff member.
2. **Customer:** find the salon, book, cancel, book again.
3. **Front desk:** check in the booking, add a walk-in, call, finish, bill.
4. **Staff:** see only their own work; ask for time off.
5. **Owner:** see the bill in reports; void it; check the plan page.
6. **Super admin:** review an application, extend a trial, view as a salon.

Check at phone width (360 px) and on a desktop. In development, login codes show on screen, and
SMS and unsent email print to the server log.

## Launch checklist
- [ ] Every issue in `STATUS.md` marked for phases 1-8 is closed
- [ ] New production database built from the migrations; row security on every table; no sample data
- [ ] All settings on the host, including `NEXT_PUBLIC_SITE_URL`, `APP_URL`, `AUTH_SECRET`, `CRON_SECRET`
- [ ] A real phone receives a login code; a real inbox receives each email
- [ ] `LAUNCH_SUBSCRIPTIONS.md` finished, including one real payment and refund
- [ ] Scheduler runs every 5 minutes; error alerts reach the founder
- [ ] A backup restored into a test project; a rollback practised
- [ ] Legal pages reviewed; contact details are real; every public claim is true
- [ ] Both apps approved; the store reviewer login works without an Indian SMS
