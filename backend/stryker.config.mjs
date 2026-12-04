// Mutation testing (`npm run test:mutation`): Stryker changes the code under
// test (a condition, a boundary, a returned value) and checks that a test
// fails. A surviving mutant is a behaviour no test pins down.
// Scope, scores and the ratchet: docs/agents/testing.md > Mutation testing.
// Options reference: https://stryker-mutator.io/docs/stryker-js/configuration

export default {
  packageManager: "npm",
  testRunner: "jest",
  jest: {
    projectType: "custom",
    configFile: "jest.config.cjs",
    // Each mutant runs only the tests that cover it.
    enableFindRelatedTests: true,
  },
  coverageAnalysis: "perTest",
  // Mutants that do not compile are discarded before any test runs.
  checkers: ["typescript"],
  tsconfigFile: "tsconfig.json",
  // Each checker holds a whole TypeScript program in memory: one per CPU core
  // (the default) runs a 64 GB machine out of memory.
  concurrency: 4,
  // The business logic: shared helpers and services. Generated pgtyped types,
  // pure type files and the embedded library (its own repo) are left out.
  mutate: [
    "src/helpers/**/*.ts",
    "src/services/**/*.ts",
    "!src/**/*.types.ts",
    "!src/**/types.ts",
  ],
  // Module-level code (constants, the env schema) runs at import, so each of
  // its mutants would need the whole suite: skipped to keep a run short.
  ignoreStatic: true,
  // Only mutants whose code or covering tests changed since the last run are
  // tested again; the rest are reused from this file.
  incremental: true,
  incrementalFile: "reports/stryker-incremental.json",
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/mutation.html" },
  // No leading dot: `send` (express.static/sendFile) refuses dot-directories
  // and Jest reads `\.` in a Windows path as an escaped regex dot, which breaks
  // the SPA tests and testPathIgnorePatterns inside a `.stryker-tmp` sandbox.
  tempDirName: "stryker-tmp",
  // `break` is a ratchet, like the coverage floor in jest.config.cjs: set a
  // few points under the measured score, raised as tests improve, never
  // lowered to get a change through.
  // Measured 2026-10-02: 44.69 (helpers 37.12, services 61.20).
  thresholds: { high: 80, low: 60, break: 40 },
};
