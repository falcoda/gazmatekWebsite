// Extra setup for the opt-in DB integration suite (jest.integration.config.cjs,
// `npm run test:db`). It runs AFTER setupEnv.ts and only overrides the database
// connection so the tests hit a REAL Postgres instead of the unit-test defaults.
//
// Point it at your DB via TEST_DATABASE_* (the suite is not in CI); the
// defaults match the throwaway container documented in docs/agents/testing.md.
process.env.DATABASE_HOST = process.env.TEST_DATABASE_HOST ?? "127.0.0.1";
process.env.DATABASE_PORT = process.env.TEST_DATABASE_PORT ?? "5432";
process.env.DATABASE = process.env.TEST_DATABASE ?? "db";
process.env.DATABASE_USERNAME = process.env.TEST_DATABASE_USERNAME ?? "user";
process.env.DATABASE_PASSWORD =
  process.env.TEST_DATABASE_PASSWORD ?? "password";
