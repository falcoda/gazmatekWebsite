// Import-graph rules for the backend (`npm run lint:deps`). They encode the
// layering described in backend/AGENTS.md and
// backend/docs/agents/architecture-and-resources.md: routes -> controllers ->
// services -> db/query, with helpers/schemas/types as shared leaves.
//
// Each `comment` is printed by the `err-long` reporter next to the violation:
// it is written as a remediation instruction (what is wrong, how to fix it,
// which AGENTS.md rule it protects), so an agent can act on it directly.
//
// Existing violations are frozen in .dependency-cruiser-known-violations.json.
// That baseline only shrinks: a frozen entry that no longer occurs fails the
// run (`staleEntriesSeverity: "error"`). After fixing one, prune it with
// `npx depcruise src --baseline --baseline-mode shrink-only`; never regenerate
// it in full to absorb a new violation.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Circular import. Break the cycle: move the shared code into a lower layer (helpers/, types/ or schemas/) or inject the dependency through a constructor, as controllers/<resource>/index.ts does for services. Cycles make module init order fragile (backend/docs/agents/architecture-and-resources.md > Structure).",
      from: {},
      to: {
        circular: true,
        // A type-only cycle is erased at compile time and cannot break module
        // initialisation; runtime cycles are the ones that bite.
        viaOnly: { dependencyTypesNot: ["type-only"] },
      },
    },
    {
      name: "routes-only-wire-http",
      severity: "error",
      comment:
        "A route imports a layer it must not touch. Routes stay thin (auth + validateRequest + controller): import only controllers/, middleware/, schemas/, helpers/, types/ and the pool from db/dbConnect.ts. Move business logic into src/services/<resource>/ and call it from the controller (backend/docs/agents/architecture-and-resources.md > Convention For Adding A Resource, Service Layer).",
      from: { path: "^src/routes/" },
      to: {
        path: "^src/",
        pathNot: [
          "^src/(routes|controllers|middleware|schemas|helpers|types)/",
          "^src/db/dbConnect\\.ts$",
        ],
      },
    },
    {
      name: "controllers-no-routes-or-apps",
      severity: "error",
      comment:
        "A controller imports routes/ or apps/. Dependencies flow routes -> controllers, never back: keep controllers HTTP-focused and let the route import the controller (backend/docs/agents/architecture-and-resources.md > Convention For Adding A Resource).",
      from: { path: "^src/controllers/" },
      to: { path: "^src/(routes|apps)/" },
    },
    {
      name: "controllers-no-sql",
      severity: "error",
      comment:
        "A controller imports src/db/query/** directly. backend/AGENTS.md Rule 1: SQL goes through a service. Add a method to src/services/<resource>/<resource>Service.ts that runs the pgtyped query, inject the service in controllers/<resource>/index.ts, and call it from the handler.",
      from: { path: "^src/controllers/" },
      to: { path: "^src/db/query/" },
    },
    {
      name: "services-no-http-layers",
      severity: "error",
      comment:
        "A service imports controllers/, routes/, apps/ or middleware/. Services hold reusable business logic and must not know about HTTP: pass plain values (ids, the tenant id from req.membership) as arguments instead, and throw AppError subclasses that the error handler maps to statuses (backend/docs/agents/architecture-and-resources.md > Service Layer).",
      from: { path: "^src/services/" },
      to: {
        path: "^src/(controllers|routes|apps|middleware)/",
        // controllers/<resource>/types.ts holds the z.infer contract types
        // (Rule 5) that service methods return: a type-only leaf, not HTTP.
        pathNot: "^src/controllers/[^/]+/types\\.ts$",
      },
    },
    {
      name: "db-is-the-bottom-layer",
      severity: "error",
      comment:
        "Code under src/db/ imports services/, controllers/, routes/, middleware/ or apps/. The db layer (pool, transactions, migrations, pgtyped queries) is the bottom of the stack: move the logic that needs the upper layer into a service that calls db/ (backend/AGENTS.md Rule 1, backend/docs/agents/database.md).",
      from: { path: "^src/db/" },
      to: { path: "^src/(services|controllers|routes|middleware|apps)/" },
    },
    {
      name: "helpers-stay-generic",
      severity: "error",
      comment:
        "A helper imports services/, controllers/, routes/ or apps/. Helpers are shared, domain-agnostic utilities used by every layer: move the domain-specific part into the service or controller that needs it, or pass it in as a parameter (backend/docs/agents/architecture-and-resources.md > Config and shared helpers).",
      from: { path: "^src/helpers/" },
      to: { path: "^src/(services|controllers|routes|apps)/" },
    },
    {
      name: "schemas-are-pure-contracts",
      severity: "error",
      comment:
        "A Zod schema module imports services/, controllers/, routes/ or db/. backend/AGENTS.md Rule 5: schemas in src/schemas/* are the single source of truth for contracts and must stay pure (zod + helpers/constants only), so the OpenAPI generator and the frontend types can load them without the app.",
      from: { path: "^src/schemas/" },
      to: { path: "^src/(services|controllers|routes|db)/" },
    },
    {
      name: "src-not-to-tests",
      severity: "error",
      comment:
        "Application code imports from tests/. Production code must never depend on test fixtures or mocks: move the shared code into src/ (helpers/ or types/) and import it from both sides (backend/docs/agents/testing.md).",
      from: { path: "^src/" },
      to: { path: "^tests/" },
    },
    {
      name: "src-not-to-dev-dep",
      severity: "error",
      comment:
        "Application code imports a devDependency, which is absent from the production image (npm ci --omit=dev). Move the package to `dependencies` in backend/package.json (respecting the 7-day publish rule of the root AGENTS.md > Shared Rules), or drop the import.",
      from: { path: "^src/" },
      to: {
        dependencyTypes: ["npm-dev"],
        // Type-only imports are erased at compile time (e.g. @types/*).
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "no-non-package-json",
      severity: "error",
      comment:
        "Application code imports an npm package that is not declared in backend/package.json (it only resolves as a transitive dependency and can vanish on any install). Add it to `dependencies` with a version published at least 7 days ago (root AGENTS.md > Shared Rules), or drop the import.",
      from: { path: "^src/" },
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment:
        "This import cannot be resolved. Fix the path or alias (@src/* -> src/*, @lib/* -> src/covaltech-tsnode-backend/*), install the missing package, or, for a missing src/db/query/**/*.types.ts, run the Rule 0 flow (db:migrate then `npm run pgtyped`) instead of writing the file by hand.",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    // Resolve but never descend into third-party code.
    doNotFollow: { path: ["node_modules"] },
    // The embedded library submodule is managed in its own repository.
    exclude: {
      path: ["^src/covaltech-tsnode-backend/"],
    },
    // Count `import type` edges as well: a type import across layers is still
    // a coupling. The cycle rule above ignores type-only edges on purpose.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      // @pgtyped/runtime only exposes nested `types`/`require` conditions.
      conditionNames: ["require", "node", "default", "types", "import"],
      extensions: [".ts", ".js", ".json", ".d.ts"],
      mainFields: ["main", "types", "typings"],
    },
    skipAnalysisNotInRules: true,
    baseline: {
      // A frozen violation that disappeared must be pruned from the baseline.
      staleEntriesSeverity: "error",
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
