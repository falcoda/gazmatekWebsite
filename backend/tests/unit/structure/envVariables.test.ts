/**
 * Rule 2 (backend/AGENTS.md): every environment variable the app reads is
 * validated in src/helpers/config/, documented in docs/EnvVariables.md and
 * listed (set or commented out) in .env.example, so a new deployment can
 * discover it.
 */
import fs from "node:fs";
import path from "node:path";

import { envSchema } from "@src/helpers/config/config";

import {
  BACKEND_ROOT,
  expectNoProblems,
  listFiles,
  toBackendPath,
} from "./structureTestUtils";

const CONFIG_DIR = path.join(BACKEND_ROOT, "src", "helpers", "config");
const ENV_DOC_FILE = path.join(BACKEND_ROOT, "docs", "EnvVariables.md");
const ENV_EXAMPLE_FILE = path.join(BACKEND_ROOT, ".env.example");

// Direct reads such as `process.env.NODE_ENV` or `process.env["NODE_ENV"]`.
// Lower-case names (npm_package_version, …) are set by npm, not by operators.
const DIRECT_ENV_READ =
  /process\.env(?:\.([A-Z][A-Z0-9_]*)|\[\s*["'`]([A-Z][A-Z0-9_]*)["'`]\s*\])/g;

const escapeRegExp = (value: string): string =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

const readEnvVariables = (): Map<string, string> => {
  const sources = new Map<string, string>();
  for (const name of Object.keys(envSchema.shape)) {
    sources.set(name, "envSchema in src/helpers/config/config.ts");
  }
  const configFiles = listFiles(CONFIG_DIR, (name) => name.endsWith(".ts"));
  for (const file of configFiles) {
    for (const match of fs
      .readFileSync(file, "utf8")
      .matchAll(DIRECT_ENV_READ)) {
      const name = match[1] ?? match[2];
      if (name && !sources.has(name)) {
        sources.set(name, toBackendPath(file));
      }
    }
  }
  return sources;
};

describe("environment variables are documented", () => {
  const variables = readEnvVariables();
  const envDoc = fs.readFileSync(ENV_DOC_FILE, "utf8");
  const envExample = fs.readFileSync(ENV_EXAMPLE_FILE, "utf8");

  it("finds the variables read by config", () => {
    expect(variables.size).toBeGreaterThan(0);
    expect(variables.has("DATABASE_HOST")).toBe(true);
  });

  it("documents every variable in docs/EnvVariables.md", () => {
    // A `#### \`NAME\`` heading or a `| \`NAME\` |` table row.
    const isDocumented = (name: string): boolean =>
      new RegExp(
        `^(#{2,6}\\s+\`${escapeRegExp(name)}\`|\\|\\s*\`${escapeRegExp(name)}\`\\s*\\|)`,
        "m",
      ).test(envDoc);

    const problems = [...variables]
      .filter(([name]) => !isDocumented(name))
      .map(
        ([name, source]) =>
          `${name} (read by ${source}) is not documented in backend/docs/EnvVariables.md. Add a \`#### \\\`${name}\\\`\` entry under its category (type, default, when it is required), or a row in the category's table.`,
      );

    expectNoProblems(
      "Undocumented environment variables (backend/AGENTS.md, Rule 2):",
      problems,
    );
  });

  it("lists every variable in .env.example", () => {
    // `NAME=value`, or `# NAME=value` for an optional one left unset.
    const isListed = (name: string): boolean =>
      new RegExp(String.raw`^#?\s*${escapeRegExp(name)}=`, "m").test(
        envExample,
      );

    const problems = [...variables]
      .filter(([name]) => !isListed(name))
      .map(
        ([name, source]) =>
          `${name} (read by ${source}) is missing from backend/.env.example. Add \`${name}=<default>\` in its section, or \`# ${name}=<example>\` when it is optional, with a one-line comment.`,
      );

    expectNoProblems(
      "Environment variables missing from .env.example (backend/AGENTS.md, Rule 2):",
      problems,
    );
  });
});
