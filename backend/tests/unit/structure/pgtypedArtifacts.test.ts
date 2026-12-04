/**
 * Rule 0 (backend/AGENTS.md): every SQL query under src/db/query/ ships with
 * the `*.types.ts` that `npm run pgtyped` generates from it, and no generated
 * file outlives its SQL source.
 */
import path from "node:path";

import {
  BACKEND_ROOT,
  expectNoProblems,
  listFiles,
  toBackendPath,
} from "./structureTestUtils";

const QUERY_ROOT = path.join(BACKEND_ROOT, "src", "db", "query");
const SQL_EXTENSION = ".sql";
const TYPES_EXTENSION = ".types.ts";

const stripExtension = (filePath: string, extension: string): string =>
  filePath.slice(0, -extension.length);

describe("pgtyped artifacts (Rule 0)", () => {
  const sqlFiles = listFiles(QUERY_ROOT, (name) =>
    name.endsWith(SQL_EXTENSION),
  );
  const typesFiles = listFiles(QUERY_ROOT, (name) =>
    name.endsWith(TYPES_EXTENSION),
  );
  const sqlBases = new Set(
    sqlFiles.map((file) => stripExtension(file, SQL_EXTENSION)),
  );
  const typesBases = new Set(
    typesFiles.map((file) => stripExtension(file, TYPES_EXTENSION)),
  );

  it("finds the query layer", () => {
    expect(sqlFiles.length).toBeGreaterThan(0);
  });

  it("generates a .types.ts for every .sql query", () => {
    const problems = sqlFiles
      .filter((file) => !typesBases.has(stripExtension(file, SQL_EXTENSION)))
      .map(
        (file) =>
          `${toBackendPath(file)} has no generated ${path.basename(file, SQL_EXTENSION)}${TYPES_EXTENSION}. Generate it, never write it by hand: from docker/ run \`docker compose --env-file .env up -d db\`, then from backend/ run \`npm run db:migrate\` and \`npm run pgtyped\`, and commit the generated file with the .sql.`,
      );

    expectNoProblems(
      "SQL queries without their pgtyped types (backend/AGENTS.md, Rule 0):",
      problems,
    );
  });

  it("keeps no .types.ts without its .sql source", () => {
    const problems = typesFiles
      .filter((file) => !sqlBases.has(stripExtension(file, TYPES_EXTENSION)))
      .map(
        (file) =>
          `${toBackendPath(file)} has no ${path.basename(file, TYPES_EXTENSION)}${SQL_EXTENSION} next to it. If the query was removed or renamed, delete this generated file (and rerun \`npm run pgtyped\` for the new name); never hand-write a *.types.ts.`,
      );

    expectNoProblems(
      "Generated pgtyped types without their SQL source (backend/AGENTS.md, Rule 0):",
      problems,
    );
  });
});
