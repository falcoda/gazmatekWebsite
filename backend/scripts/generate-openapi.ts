/**
 * Generates a static OpenAPI 3.0 document at `backend/openapi.json` from the Zod
 * schemas — the very same spec served at `/docs/json`, but written to disk so
 * the frontend can derive its API types from it (see the frontend's
 * `npm run generate:api`).
 *
 * This script never connects to the database. `helpers/config` validates the
 * required `DATABASE_*` env vars at import time and would `process.exit(1)` if
 * they were missing, so we seed harmless placeholders for any UNSET required var
 * before importing the spec builder. When a real `.env` is present its values
 * win (placeholders only fill gaps), and none of these values affect the
 * generated spec anyway — they exist solely to satisfy the import-time env guard
 * on machines without a configured `.env` (CI, fresh clone).
 *
 * Lives under `scripts/` (ESLint-ignored, never bundled by `tsc`) and is run via
 * `ts-node` so it can import the application's `@src/*` modules directly.
 */
import { writeFileSync } from "fs";
import { resolve } from "path";

// Only the DATABASE_* vars are unconditionally required by config's env guard.
// Seed placeholders for any that are unset; the spec carries no DB information.
const REQUIRED_ENV_PLACEHOLDERS: Record<string, string> = {
  DATABASE_HOST: "localhost",
  DATABASE: "openapi-generation",
  DATABASE_USERNAME: "openapi",
  DATABASE_PASSWORD: "openapi",
};

for (const [key, value] of Object.entries(REQUIRED_ENV_PLACEHOLDERS)) {
  if (!process.env[key]) {
    process.env[key] = value;
  }
}

async function main(): Promise<void> {
  // Imported lazily so the placeholders above are applied before `config` loads.
  const { buildSwaggerSpec } = await import("@src/helpers/swagger");

  const spec = buildSwaggerSpec();
  const outputPath = resolve(process.cwd(), "openapi.json");

  writeFileSync(outputPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");

  console.log(`✅ OpenAPI spec written to ${outputPath}`);
}

main().catch((error) => {
  console.error("❌ Failed to generate the OpenAPI spec");
  console.error(error);
  process.exit(1);
});
