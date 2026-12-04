// Opt-in DB integration suite: runs tests/db-integration/** against a REAL
// Postgres (migrations + seeds + real pgtyped queries). Excluded from the
// default `npm run test`. Run with `npm run test:db` (needs a reachable DB).
const base = require("./jest.config.cjs");

module.exports = {
  ...base,
  roots: ["<rootDir>/tests/db-integration"],
  testPathIgnorePatterns: ["/node_modules/"],
  setupFiles: ["<rootDir>/tests/setupEnv.ts", "<rootDir>/tests/setupDbEnv.ts"],
};
