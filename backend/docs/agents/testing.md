# Testing

When to read this: before you add or change a test, a Jest config
(`jest.config.cjs`, `jest.integration.config.cjs`), the mutation testing
config (`stryker.config.mjs`), the test env setup
(`tests/setupEnv.ts`, `tests/setupDbEnv.ts`), or ship a new domain or SQL query
(both need tests). The map's short version is the
[Tests section of the backend map](../../AGENTS.md#tests).

## Tests

Two layers:

- **Default suite** (`npm run test`) — Jest + Supertest, **DB mocked** (pgtyped
  query modules are `jest.mock`ed). Fast, no Docker, runs in CI and gates the
  build. This is where unit + mocked-integration tests live.
- **DB integration suite** (`npm run test:db`) — opt-in, runs `tests/db-integration/**`
  against a **real Postgres** (`jest.integration.config.cjs`): it applies the
  migrations + seeds and exercises real pgtyped queries (auth flow, example CRUD,
  `bulkInsert` + org/membership). It is excluded from the default run and is **not
  wired into CI** — run it locally/on-demand (e.g. before a schema-touching merge)
  against a throwaway Postgres.

Main files:

- `jest.config.cjs` / `jest.integration.config.cjs`
- `tests/setupEnv.ts` (base env) / `tests/setupDbEnv.ts` (real DB connection)
- `tests/unit/**`, `tests/integration/**` (mocked), `tests/db-integration/**` (real SQL)

Commands:

- `npm run test` — full mocked suite (no DB needed)
- `npm run test:integration` — only the mocked `tests/integration/**` subset
- `npm run test:coverage` — mocked suite with the coverage report and threshold gate
- `npm run test:mutation` — Stryker mutation testing (see [Mutation testing](#mutation-testing))
- `npm run test:db` — real-SQL suite; point it at a DB via `TEST_DATABASE_*`
  (e.g. a throwaway `docker run -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password -e POSTGRES_DB=db -p 5432:5432 postgres:17`)

Rules:

- use `tests/setupEnv.ts` for test env; the default suite must never require a live DB
- `jest.config.cjs` lists `src` as a root next to `tests` so
  `jest --findRelatedTests src/<file>` (the agent Stop hook, Stryker) maps a
  source file to its tests; never put a `*.test.ts` under `src/`
- a new domain ships with unit tests (mocked) AND, when it adds SQL, a path in the
  DB integration suite that exercises the real query
- start with stable template endpoints such as health, docs, auth, validation, and rate limiting
- `jest.config.cjs` sets an anti-regression coverage floor (`coverageThreshold`,
  just below the current numbers) and CI runs `npm run test:coverage`: ratchet it
  up as coverage grows, never lower it to make a PR pass — add the missing test
- in a `jest.mock` factory, type `requireActual` with an
  `import type * as Module` instead of `typeof import(...)` (lint rule)
- for tests or multiple boots in the same process, reset the lifecycle with
  `resetLifecycleState()` (see [platform-services.md](platform-services.md))

## Mutation testing

Coverage says a line ran; mutation testing says a test would notice if it were
wrong. `npm run test:mutation` runs [Stryker](https://stryker-mutator.io)
([stryker.config.mjs](../../stryker.config.mjs)): it changes the code (a
condition, a boundary, a returned value, a removed call) one mutant at a time
and runs the tests that cover it. A **survived** mutant is a behaviour no test
pins down: add the assertion that kills it, or delete the code if nothing
needs it.

- **Scope**: `src/helpers/**` and `src/services/**`, minus the pgtyped
  `*.types.ts` and the pure `types.ts` files. Module-level code (constants, the
  env schema) is skipped (`ignoreStatic`): each of its mutants would need the
  whole suite.
- **Runner**: `@stryker-mutator/jest-runner` on `jest.config.cjs` (mocked
  suite, no database), `perTest` coverage so a mutant runs only its tests, and
  the TypeScript checker, which discards mutants that do not compile before any
  test runs. `concurrency: 4` keeps the checkers' memory in bounds.
- **Incremental**: results are kept in `reports/stryker-incremental.json`; the
  next run re-tests only mutants whose code or covering tests changed. The HTML
  report is `reports/mutation/mutation.html`. `reports/` and the
  `stryker-tmp/` sandboxes are gitignored. Delete the incremental file to force
  a full run.
- **Ratchet**: `thresholds.break` fails the run under that score. It sits a few
  points below the measured score and only goes up: raise it when tests
  improve, never lower it to get a change through (same rule as the coverage
  floor).

Measured on 2026-10-02 (first full run: 1465 mutants, 41 files, 15 min at
`concurrency: 4`; an unchanged incremental run takes about 25 s):

| Area           | Score | Weakest files                                                                      |
| -------------- | ----- | ---------------------------------------------------------------------------------- |
| all            | 44.69 | `thresholds.break` = 40                                                            |
| `src/helpers`  | 37.12 | `config.ts` 19.9, `html.ts` 26.0 (style allowlist regexes), `errorHandler.ts` 11.5 |
| `src/services` | 61.20 | `notifications` 16.7, `mailer` 25.5, `blog` 46.8                                   |

Mutants of `config.ts` that break env parsing call `process.exit(1)` and crash
their Jest worker; Stryker restarts it and the run goes on, slower. Run the
whole thing weekly (or before a release), not on every PR.
