import js from "@eslint/js";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import unusedImports from "eslint-plugin-unused-imports";
import globals from "globals";
import tseslint from "typescript-eslint";

import noMagicStringComparison from "./eslint-rules/noMagicStringComparison.mjs";

// ---------------------------------------------------------------------------
// Rules from AGENTS.md promoted to lint errors. ESLint keeps a single
// `no-restricted-syntax` option list per file, so a block that re-declares the
// rule (to lift one selector for a sanctioned file) must list the others again:
// build those lists with `restrictSyntax`, never by copy-paste.
// ---------------------------------------------------------------------------

// Manual transaction control must go through withTransaction() so it is never
// partially applied or leaked (see Rule 1 / src/db/transaction.ts).
const NO_MANUAL_TRANSACTION = {
  selector:
    "CallExpression[callee.property.name='query'] > Literal[value=/^\\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/i]",
  message:
    "Do not issue BEGIN/COMMIT/ROLLBACK by hand — use withTransaction() from @src/db/transaction.",
};

// Rule 4: HTTP statuses are centralised constants.
const NO_LITERAL_HTTP_STATUS = {
  selector:
    "CallExpression[callee.property.name=/^(status|sendStatus)$/] > Literal[raw=/^\\d+$/]",
  message:
    "Use HTTP_STATUS from @src/helpers/error/constants, never a numeric status literal (Rule 4).",
};

// Rule 5: validated() in helpers/validation.ts is the one boundary cast.
const NO_DOUBLE_CAST = {
  selector:
    "TSAsExpression > TSAsExpression[typeAnnotation.type='TSUnknownKeyword']",
  message:
    "No `as unknown as` cast: type the value (ValidatedRequest, z.infer, pgtyped). validated() is the only sanctioned boundary cast (Rule 5).",
};

// Rule 1: SQL lives in src/db/query/<entity>/ and is called through pgtyped.
const NO_RAW_QUERY = {
  selector:
    "CallExpression[callee.property.name='query']:matches([callee.object.name=/^(pool|client|db)$/], [callee.object.property.name=/^(pool|client|db)$/])",
  message:
    "No raw SQL in services, controllers or routes: write it in src/db/query/<entity>/ and call the generated pgtyped query (Rule 1).",
};

const NO_PLAIN_ERROR = {
  selector: "NewExpression[callee.name='Error']",
  message:
    "Throw an AppError subclass from @src/helpers/error/errors, never a plain Error.",
};

const SRC_RESTRICTED_SYNTAX = [
  NO_MANUAL_TRANSACTION,
  NO_LITERAL_HTTP_STATUS,
  NO_DOUBLE_CAST,
];

const BUSINESS_RESTRICTED_SYNTAX = [
  ...SRC_RESTRICTED_SYNTAX,
  NO_RAW_QUERY,
  NO_PLAIN_ERROR,
];

const restrictSyntax = (selectors, ...lifted) => [
  "error",
  ...selectors.filter((selector) => !lifted.includes(selector)),
];

// ---------------------------------------------------------------------------
// Lint presets (typescript-eslint strict, SonarJS, Unicorn). Measured on
// adoption, rule by rule: docs/agents/lint-presets.md. A rule that flags
// existing code is fixed, frozen in eslint-suppressions.json (shrink-only), or
// turned off below with the reason; never silenced inline.
// ---------------------------------------------------------------------------

const APP_FILES = ["src/**/*.ts"];
const TEST_FILES = ["tests/**/*.ts"];
const APP_AND_TEST_FILES = [...APP_FILES, ...TEST_FILES];

const withFiles = (configs, files) =>
  configs.map((config) => ({ ...config, files }));

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "build/**",
      "coverage/**",
      // Stryker output and its sandbox copies of the package.
      "reports/**",
      "stryker-tmp/**",
      // Build/infra scripts are plain CommonJS, not application code.
      "scripts/**",
      // Embedded library submodule — managed in its own repo, never lint it.
      "src/covaltech-tsnode-backend/**",
      // pgtyped generated artifacts — never lint or auto-fix these (Rule 0)
      "src/db/query/**/*.types.ts",
    ],
  },
  {
    // No inline config: an `eslint-disable` comment is ignored and reported
    // (fix the code, or freeze legacy debt with `--suppress-rule`, see the
    // root AGENTS.md > Ratchets). Silencing a rule is only possible in this
    // file, which CODEOWNERS covers.
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },
  js.configs.recommended,
  {
    // Plain JS/CJS files (config files, scripts) run on Node.
    files: ["**/*.{js,cjs,mjs}"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  ...tseslint.configs.recommended,
  // strict-type-checked on the application (see the type-aware block below);
  // the syntactic strict preset on tests. tsconfig.json type-checks the tests
  // too, but the type-aware rules were measured and adopted on src/ only.
  ...withFiles(tseslint.configs.strictTypeChecked, APP_FILES),
  ...withFiles(tseslint.configs.strict, TEST_FILES),
  { ...sonarjs.configs.recommended, files: APP_AND_TEST_FILES },
  { ...unicorn.configs.recommended, files: APP_AND_TEST_FILES },
  {
    files: APP_AND_TEST_FILES,
    rules: {
      // Every hit is a driver or handler implementing a Promise-returning
      // contract without awaiting; `async` keeps a sync throw a rejection.
      "@typescript-eslint/require-await": "off",
      // Express, pg and the AGENTS.md examples use req/res/err/env/db.
      "unicorn/name-replacements": "off",
      // pg rows, pgtyped results and the JSON contracts use null.
      "unicorn/no-null": "off",
      // Files are camelCase (authService.ts, exampleCRUD.ts) by convention.
      "unicorn/filename-case": "off",
      // The build is CommonJS (tsconfig module) and Jest re-requires modules.
      "unicorn/prefer-module": "off",
      // Comment layout is style, not a bug class; Prettier owns formatting.
      "unicorn/single-line-block-comment-style": "off",
      // pgtyped names its query objects getX/createX and the Zod schemas are
      // named after their operation (createExampleBodySchema).
      "unicorn/no-non-function-verb-prefix": "off",
      // Flags functions returning booleans (toBoolean) and pgtyped queries.
      "unicorn/consistent-boolean-name": "off",
      // Routers register at module level and services are lazy singletons
      // (getMailerService); both are documented patterns.
      "unicorn/no-top-level-side-effects": "off",
      "unicorn/no-top-level-assignment-in-function": "off",
      // Zod schemas nest builder calls by design (z.array(z.object(...))).
      "unicorn/max-nested-calls": "off",
      // Style only: if/else vs ternary, and member order inside a class.
      "unicorn/prefer-ternary": "off",
      "unicorn/consistent-class-member-order": "off",
      // Fail fast on a broken environment (Rule 2) and on shutdown: this is a
      // server process, process.exit is the intended way out.
      "unicorn/no-process-exit": "off",
    },
  },
  {
    files: TEST_FILES,
    rules: {
      // Local helpers inside describe() keep a test file readable top-down.
      "unicorn/consistent-function-scoping": "off",
    },
  },
  {
    // Structural tests assert through expectNoProblems() (structureTestUtils),
    // which SonarJS does not follow across files.
    files: ["tests/unit/structure/**/*.ts"],
    rules: {
      "sonarjs/assertions-in-tests": "off",
    },
  },
  {
    files: ["**/*.ts"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node },
    },
    plugins: {
      "simple-import-sort": simpleImportSort,
      "unused-imports": unusedImports,
    },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      // `import type { … }` for type-only imports, auto-fixed on --fix.
      "@typescript-eslint/consistent-type-imports": "error",
      // Use the logger (src/helpers/logger.ts), never console.* (AGENTS.md).
      "no-console": "error",
      // unused-imports replaces @typescript-eslint/no-unused-vars (which must
      // be off to avoid duplicate reports) and removes unused imports on --fix.
      // Prefix with `_` to intentionally keep an unused var or argument.
      "@typescript-eslint/no-unused-vars": "off",
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "error",
        {
          vars: "all",
          varsIgnorePattern: "^_",
          args: "after-used",
          argsIgnorePattern: "^_",
        },
      ],
      "object-curly-spacing": ["error", "always"],
      semi: ["error", "always"],
      "no-restricted-syntax": restrictSyntax([NO_MANUAL_TRANSACTION]),
    },
  },
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(SRC_RESTRICTED_SYNTAX),
      // Rule 2: env vars are read and validated once, in helpers/config.
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message:
            "Read settings from `config` (@src/helpers/config), never process.env: env vars are validated once at startup (Rule 2).",
        },
      ],
    },
  },
  {
    files: [
      "src/services/**/*.ts",
      "src/controllers/**/*.ts",
      "src/routes/**/*.ts",
    ],
    rules: {
      "no-restricted-syntax": restrictSyntax(BUSINESS_RESTRICTED_SYNTAX),
    },
  },
  {
    // The transaction helper and the migration runner are the only places
    // allowed to drive transactions directly.
    files: ["src/db/transaction.ts", "src/db/runSqlFiles.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        SRC_RESTRICTED_SYNTAX,
        NO_MANUAL_TRANSACTION,
      ),
    },
  },
  {
    // Home of validated(), the single intentional boundary cast.
    files: ["src/helpers/validation.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        SRC_RESTRICTED_SYNTAX,
        NO_DOUBLE_CAST,
      ),
    },
  },
  {
    // Config is where process.env gets validated. It also reports a broken
    // environment on the console: the logger depends on that same config.
    files: ["src/helpers/config/**/*.ts"],
    rules: {
      "no-restricted-properties": "off",
      "no-console": "off",
    },
  },
  {
    // No magic strings (Rule 4): compare against a named constant, never a
    // string literal (`status === STATUS.ACTIVE`, not `status === "active"`).
    files: ["src/**/*.ts"],
    plugins: {
      local: {
        rules: { "no-magic-string-comparison": noMagicStringComparison },
      },
    },
    rules: {
      "local/no-magic-string-comparison": "error",
    },
  },
  {
    // Type-aware rules: promises and deprecations need the type checker.
    files: ["src/**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-deprecated": "error",
      // A number always renders the same in a template literal; nullish,
      // objects and `any` (`${maybeUndefined}`) are still rejected.
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
    },
  },
  prettierRecommended,
  {
    files: ["**/*.ts"],
    rules: {
      // endOfLine "auto" avoids false CRLF/LF diffs: ESLint normalises line
      // endings to LF before handing source to the prettier rule.
      "prettier/prettier": ["error", { endOfLine: "auto", useTabs: false }],
    },
  },
  {
    // Test files legitimately rely on `any` mocks and dynamic require()
    // (e.g. re-requiring modules after jest.resetModules()).
    files: ["tests/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // CommonJS config files (jest configs, etc.) legitimately use require().
    files: ["**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
);
