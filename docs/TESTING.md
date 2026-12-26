# Testing

## Which database?
Tests, migrations and scripts use the database in `.env.local`. Until Phase 1 there is only one.
Check which one it is before running anything that writes.

## Automated checks
| Check | Command | Changes data? |
|---|---|---|
| Types | `npm run type-check` | No |
| Lint | `npm run lint` | No |
| Production build | `npm run build` | No |
| Security advisories | `npm audit` | No |
| Subscriptions | `npm run test:plans` | Rolled back |

**Subscription tests:** each file runs in one transaction that is always rolled back
(`tests/harness.mts`), with email off and Razorpay faked. Run them one after another: they lock the
same salon rows. While they run they hold those rows, so don't run them on a database with real
customers. `npm run test:plans` needs a Unix-style shell (Git Bash on Windows).

**Not covered yet:** booking, queue, billing, permissions, salon-to-salon isolation. Phase 1 adds them.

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
