# Sanwaro web

Salon software for India: online booking, walk-in queue, billing, team and marketing tools. By RNP
Tech Solutions. This app holds the public website, owner dashboard, staff portal and Sanwaro HQ.

Next.js 16, React 19, TypeScript, Tailwind CSS, PostgreSQL with PostGIS (Supabase).

## Run it
1. `npm install`
2. Create `.env.local` with at least `DATABASE_URL`, `AUTH_SECRET` and `APP_URL`. Email needs the
   `SMTP_*` settings in [docs/ONBOARDING_FLOW.md](docs/ONBOARDING_FLOW.md); payments need the
   Razorpay settings in [docs/LAUNCH_SUBSCRIPTIONS.md](docs/LAUNCH_SUBSCRIPTIONS.md).
3. `npm run dev`, then open http://localhost:4028

Check which database `.env.local` points to before running migrations, scripts or tests.

## Commands
| Command | Use |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm run type-check`, `npm run lint` | Code checks |
| `npm test` | Automated tests; needs a local Postgres, see `docs/TESTING.md` |
| `npm run db:migrate` | Apply new database migrations |

## Documents
| File | Holds |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Working rules for AI-assisted sessions |
| [docs/STATUS.md](docs/STATUS.md) | What is done, known issues, next step |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phases to launch |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Vision, users, plans, product rules |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the system fits together |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What was decided and why |
| [docs/TESTING.md](docs/TESTING.md) | How to test; launch checklist |

Feature detail: [salon dashboard](docs/SALON_ADMIN_PLAN.md), [staff](docs/STAFF_PLAN.md),
[subscriptions](docs/SUBSCRIPTION_PLAN.md), [onboarding](docs/ONBOARDING_FLOW.md),
[subscription launch](docs/LAUNCH_SUBSCRIPTIONS.md), [technical debt](docs/TECH_DEBT.md).
