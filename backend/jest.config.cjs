// sanitize-html >= 2.17.7 depends on the ESM-only htmlparser2 family. Node 22
// loads them from the CommonJS build through require(esm), but Jest's module
// system does not, so Jest compiles them to CommonJS like the TypeScript files.
const ESM_ONLY_DEPENDENCIES = [
  "htmlparser2",
  "domhandler",
  "domutils",
  "dom-serializer",
  "domelementtype",
  "entities",
];

module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  transform: {
    "^.+\\.ts$": "ts-jest",
    "^.+\\.js$": [
      "ts-jest",
      { tsconfig: { allowJs: true, module: "commonjs" } },
    ],
  },
  transformIgnorePatterns: [
    `node_modules[\\\\/](?!(?:.*[\\\\/]node_modules[\\\\/])?(?:${ESM_ONLY_DEPENDENCIES.join("|")})[\\\\/])`,
  ],
  rootDir: ".",
  // src is a root too, so Jest maps which test imports which source file:
  // `--findRelatedTests src/…` (the agent Stop hook, Stryker) finds nothing
  // without it. Tests still only come from tests/ (no *.test.ts under src).
  roots: ["<rootDir>/src", "<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  // The DB integration suite is opt-in (real Postgres) — run it via
  // `npm run test:db` (jest.integration.config.cjs), never in the default run.
  // The embedded library submodule is tested in its own repository: with src
  // as a root, a test it ships must never be collected here.
  testPathIgnorePatterns: [
    "/node_modules/",
    "<rootDir>/tests/db-integration/",
    "<rootDir>/src/covaltech-tsnode-backend/",
  ],
  setupFiles: ["<rootDir>/tests/setupEnv.ts"],
  moduleNameMapper: {
    "^@src/(.*)$": "<rootDir>/src/$1",
    "^@lib/(.*)$": "<rootDir>/src/covaltech-tsnode-backend/$1",
  },
  clearMocks: true,
  // Coverage measures the logic layers (helpers, services, controllers,
  // middleware, schemas) — mirroring the frontend's vitest setup so an untested
  // service is visible, not silently uncovered. Excluded: pgtyped-generated
  // `*.types.ts`, the embedded backend lib (its own repo), bootstrap/boot wiring
  // (`index.ts`, `apps/`), type-only modules, and SQL migrations/seeds.
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/index.ts",
    "!src/apps/**",
    "!src/types/**",
    "!src/**/*.types.ts",
    "!src/db/migrations/**",
    "!src/db/seeds/**",
    "!src/covaltech-tsnode-backend/**",
  ],
  // Anti-regression floor (just below current numbers). CI runs `test:coverage`,
  // so dropping below this fails the build. Ratchet UP as coverage grows; never
  // lower to make a PR pass — add the missing test (see backend/AGENTS.md > Tests).
  coverageThreshold: {
    global: {
      statements: 90,
      branches: 76,
      functions: 90,
      lines: 90,
    },
  },
};
