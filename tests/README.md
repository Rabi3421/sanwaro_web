# Tests

Each `*.test.mts` runs against the database in `.env.local` inside one transaction that is
always rolled back. Run one:

    npx tsx --conditions=react-server --env-file=.env.local --tsconfig tsconfig.json tests/subscription-trial.test.mts

It prints `ALL CHECKS PASSED` (and `rolled back`) or the first `CHECK FAILED`.
