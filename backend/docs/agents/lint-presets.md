# Lint Presets

When to read this: before you change `eslint.config.mjs` or
`eslint-suppressions.json`, or when a typescript-eslint, `sonarjs/*` or
`unicorn/*` rule fails and you want to know why it is on. The checks
`npm run lint` chains are listed in the
[backend map](../../AGENTS.md#harness-checks).

## What runs

On top of `@eslint/js` and `typescript-eslint` recommended:

| Preset                                                     | Files                | Type-aware                                                               |
| ---------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------ |
| typescript-eslint `strictTypeChecked`                      | `src/**`             | yes (`tsconfig.json`)                                                    |
| typescript-eslint `strict`                                 | `tests/**`           | no: type-aware rules not adopted on tests (`tsc` still type-checks them) |
| `eslint-plugin-sonarjs` recommended                        | `src/**`, `tests/**` | where types exist                                                        |
| `eslint-plugin-unicorn` recommended, minus the rules below | `src/**`, `tests/**` | no                                                                       |

`eslint-rules/` and the root config files keep the base presets only:
`eslint-rules/noMagicStringComparison.mjs` is shared verbatim by the CovalTech
templates and must stay identical.

## How a rule failure is handled

1. Fix the code. Most failures are mechanical (`--fix` handles the node:
   protocol, numeric separators, `replaceAll`, `String.raw`, …).
2. A rule that catches real mistakes but costs too much to fix now is frozen:
   `npx --no-install eslint . --suppress-rule <rule>` records the current count per file in
   [eslint-suppressions.json](../../eslint-suppressions.json). The file only
   shrinks: once a violation is fixed, ESLint fails until
   `npx --no-install eslint . --prune-suppressions` removes the entry. Never add an entry
   for new code.
3. A rule that is pure noise here, or contradicts a documented convention, is
   turned off in `eslint.config.mjs` with a one-line reason next to it.

Never an inline `eslint-disable` (root [AGENTS.md](../../../AGENTS.md) >
Shared Rules).

## Adoption measurement

Measured on 2026-10-02 on `src/**` and `tests/**`: 955 violations (48
typescript-eslint, 28 SonarJS, 879 Unicorn), not counting the rules already
off before the presets. 159 remained once the rules below were turned off;
155 were fixed and 4 frozen. Counts are `src` / `tests`.

### typescript-eslint strict

| Rule                                                                | src | tests | Decision                                                                                                      |
| ------------------------------------------------------------------- | --- | ----- | ------------------------------------------------------------------------------------------------------------- |
| `require-await`                                                     | 18  | 0     | off: every hit is a driver or handler implementing a Promise contract; `async` keeps a sync throw a rejection |
| `no-unnecessary-condition`                                          | 7   | 0     | fixed (dead `??` fallback, `sendFile` callback typed `err?: Error`, cookie reads)                             |
| `restrict-template-expressions`                                     | 6   | 0     | `allowNumber: true`; the one `any` (metrics route) fixed                                                      |
| `no-unsafe-enum-comparison`                                         | 4   | 0     | fixed: `config.nodeEnv` is the app's `NODE_ENV` union, cast to the lib enum only for `initSharedLib`          |
| `use-unknown-in-catch-callback-variable`                            | 3   | 0     | fixed                                                                                                         |
| `no-unsafe-assignment` / `-argument` / `-member-access` / `-return` | 7   | 0     | fixed: `readCookie()` (helpers/authCookies.ts), typed `getRouteLabel()`                                       |
| `no-unnecessary-type-assertion`                                     | 2   | 0     | fixed (autofix)                                                                                               |
| `no-extraneous-class`                                               | 1   | 0     | fixed: `ErrorHandler` is an object                                                                            |
| `no-require-imports`, `no-explicit-any`, `no-unused-vars`           | 11  | 36    | unchanged: already off (tests re-require modules; `unused-imports` replaces `no-unused-vars`)                 |

### SonarJS

| Rule                                                | src | tests | Decision                                                                                                                           |
| --------------------------------------------------- | --- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `assertions-in-tests`                               | 0   | 10    | off in `tests/unit/structure/**` only: those tests assert through `expectNoProblems()`, which SonarJS does not follow across files |
| `super-linear-regex`                                | 4   | 0     | fixed: `/\/+$/` replaced by `trimTrailingSlashes()` (helpers/url.ts)                                                               |
| `no-nested-template-literals`                       | 1   | 1     | fixed                                                                                                                              |
| `no-nested-conditional`                             | 2   | 0     | fixed                                                                                                                              |
| `regex-complexity`                                  | 2   | 0     | frozen: the `rgba()` / `hsla()` style allowlists in helpers/html.ts are security filters, rewrite them with tests                  |
| `prefer-specific-assertions`                        | 0   | 2     | fixed                                                                                                                              |
| `cognitive-complexity`                              | 1   | 0     | fixed: env cross-checks split into `requireFields()` / `checkJwtKey()`                                                             |
| `concise-regex`, `no-alphabetical-sort`, `void-use` | 3   | 0     | fixed (code-unit comparator keeps migration order locale-independent)                                                              |
| `no-hardcoded-passwords`                            | 1   | 0     | frozen: `DUMMY_PASSWORD_HASH` is the timing decoy of the login path, not a credential                                              |
| `no-async-constructor`                              | 1   | 0     | fixed: the S3 driver checks its bucket lazily on first use (`ensureReady()`, retried after a failure)                              |

### Unicorn

| Rule                                                                                                          | src | tests | Decision                                                                                  |
| ------------------------------------------------------------------------------------------------------------- | --- | ----- | ----------------------------------------------------------------------------------------- |
| `name-replacements`                                                                                           | 126 | 197   | off: `req`/`res`/`err`/`env`/`db` are the Express and pg idiom                            |
| `no-null`                                                                                                     | 58  | 52    | off: pg rows, pgtyped and the JSON contracts use `null`                                   |
| `single-line-block-comment-style`                                                                             | 72  | 8     | off: comment layout is style                                                              |
| `filename-case`                                                                                               | 31  | 34    | off: files are camelCase by convention                                                    |
| `prefer-node-protocol`                                                                                        | 20  | 22    | fixed (autofix)                                                                           |
| `prefer-module`                                                                                               | 2   | 31    | off: CommonJS build, Jest re-requires modules                                             |
| `no-non-function-verb-prefix`                                                                                 | 32  | 0     | off: pgtyped query objects (`getUserByEmail`) and Zod schemas (`createExampleBodySchema`) |
| `no-top-level-assignment-in-function`, `no-top-level-side-effects`                                            | 48  | 1     | off: module-level routers and lazy service singletons are documented patterns             |
| `prefer-ternary`, `consistent-class-member-order`                                                             | 15  | 9     | off: style only                                                                           |
| `max-nested-calls`                                                                                            | 19  | 0     | off: Zod builders nest by design                                                          |
| `consistent-function-scoping`                                                                                 | 2   | 13    | fixed in `src`; off in tests (helpers inside `describe`)                                  |
| `numeric-separators-style`, `text-encoding-identifier-case`, `prefer-string-raw`, `prefer-string-replace-all` | 18  | 16    | fixed (`lib` raised to ES2023, native on Node >= 22)                                      |
| `consistent-boolean-name`                                                                                     | 7   | 3     | off: flags boolean-returning functions and pgtyped queries                                |
| `no-error-property-assignment`                                                                                | 0   | 6     | fixed: `S3ServiceError` test class                                                        |
| `no-process-exit`                                                                                             | 3   | 0     | off: fail fast on a broken env (Rule 2) and on shutdown                                   |
| `no-unsafe-string-replacement`                                                                                | 2   | 0     | fixed: replacement functions, as [seo-and-geo.md](seo-and-geo.md) requires                |
| 22 other rules (1 to 3 hits each)                                                                             | 24  | 8     | fixed                                                                                     |

Frozen in `eslint-suppressions.json`: 4 violations (3 rules, 3 files).
