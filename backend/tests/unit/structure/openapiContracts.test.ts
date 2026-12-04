/**
 * Rule 5 (backend/docs/agents/validation-and-contracts.md): the Zod
 * schema a route validates against is the SAME object the OpenAPI document
 * declares, so the spec (and the frontend types generated from it) can never
 * drift from runtime validation.
 */
import path from "node:path";

import type * as ValidationModule from "@src/helpers/validation";
import type { RequestSchemas } from "@src/helpers/validation";
import { authPaths } from "@src/openapi/auth";
import { contactPaths } from "@src/openapi/contact";
import { buildDocument, COMPONENTS } from "@src/openapi/document";
import { examplePaths } from "@src/openapi/example";
import { healthPaths } from "@src/openapi/health";
import { organizationPaths } from "@src/openapi/organization";
import { z } from "zod";

import {
  BACKEND_ROOT,
  expectNoProblems,
  listFiles,
} from "./structureTestUtils";

// Every validateRequest(...) call made while the routes load, in order.
const mockValidatedSchemas: RequestSchemas[] = [];

jest.mock("@src/helpers/validation", () => {
  const actual = jest.requireActual<typeof ValidationModule>(
    "@src/helpers/validation",
  );
  return {
    ...actual,
    validateRequest: (schemas: RequestSchemas) => {
      mockValidatedSchemas.push(schemas);
      return actual.validateRequest(schemas);
    },
  };
});

type RequestPart = keyof RequestSchemas;

const ALL_PATHS = [
  authPaths,
  contactPaths,
  examplePaths,
  healthPaths,
  organizationPaths,
];
// Only request bodies become named components: zod-openapi expands query and
// path schemas (`requestParams`) into individual OpenAPI parameters.
const PARTS_REQUIRING_COMPONENT: ReadonlySet<RequestPart> = new Set(["body"]);

/** Every Zod schema reachable from the OpenAPI path declarations. */
const collectSchemas = (
  value: unknown,
  found = new Set<z.ZodType>(),
  seen = new Set<object>(),
): Set<z.ZodType> => {
  if (value instanceof z.ZodType) {
    found.add(value);
    return found;
  }
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return found;
  }
  seen.add(value);
  for (const child of Object.values(value)) {
    collectSchemas(child, found, seen);
  }
  return found;
};

/** Export name of each schema in src/schemas/*, for readable messages. */
const loadSchemaNames = async (): Promise<Map<z.ZodType, string>> => {
  const names = new Map<z.ZodType, string>();
  const files = listFiles(path.join(BACKEND_ROOT, "src", "schemas"), (name) =>
    name.endsWith(".ts"),
  );
  for (const file of files) {
    const moduleExports: Record<string, unknown> = await import(file);
    for (const [exportName, value] of Object.entries(moduleExports)) {
      if (value instanceof z.ZodType && !names.has(value)) {
        names.set(value, `${exportName} (src/schemas/${path.basename(file)})`);
      }
    }
  }
  return names;
};

describe("OpenAPI contracts match runtime validation (Rule 5)", () => {
  let schemaNames = new Map<z.ZodType, string>();
  const nameOf = (schema: z.ZodType): string =>
    schemaNames.get(schema) ??
    "an inline schema (not exported from src/schemas/)";

  const validatedParts = (): Array<{ part: RequestPart; schema: z.ZodType }> =>
    mockValidatedSchemas.flatMap((schemas) =>
      (Object.keys(schemas) as RequestPart[]).flatMap((part) => {
        const schema = schemas[part];
        return schema ? [{ part, schema }] : [];
      }),
    );

  beforeAll(async () => {
    await import("@src/routes");
    schemaNames = await loadSchemaNames();
  });

  it("records the validateRequest calls of the routes", () => {
    expect(validatedParts().length).toBeGreaterThan(0);
  });

  it("documents every validated schema in src/openapi/", () => {
    const documented = collectSchemas(ALL_PATHS);
    const problems = validatedParts()
      .filter(({ schema }) => !documented.has(schema))
      .map(
        ({ part, schema }) =>
          `${nameOf(schema)} validates a request ${part} but no operation in src/openapi/<resource>.ts declares it. Reference the SAME schema object in that operation (\`requestBody: jsonBody(schema)\` for a body, \`requestParams: { query | path: schema }\` otherwise); never declare a copy.`,
      );

    expectNoProblems(
      "Validated schemas missing from the OpenAPI paths (backend/docs/agents/validation-and-contracts.md > Swagger):",
      problems,
    );
  });

  it("registers every validated body schema as a component", () => {
    const registered = new Set<z.ZodType>(Object.values(COMPONENTS));
    const problems = validatedParts()
      .filter(
        ({ part, schema }) =>
          PARTS_REQUIRING_COMPONENT.has(part) && !registered.has(schema),
      )
      .map(
        ({ part, schema }) =>
          `${nameOf(schema)} validates a request ${part} but is not registered in COMPONENTS (src/openapi/document.ts). Add it under a stable PascalCase name so the frontend type generator (npm run generate:api) can name the contract, then run \`npm run generate:openapi\`.`,
      );

    expectNoProblems(
      "Validated schemas missing from COMPONENTS (backend/docs/agents/validation-and-contracts.md > Swagger):",
      problems,
    );
  });

  it("emits every registered component in the generated document", () => {
    const emitted = new Set(
      Object.keys(buildDocument().components?.schemas ?? {}),
    );
    const problems = Object.entries(COMPONENTS)
      .filter(([name]) => !emitted.has(name))
      .map(
        ([name, schema]) =>
          `COMPONENTS.${name} (${nameOf(schema)}) is registered but no operation references it, so it never reaches openapi.json. Reference it from an operation in src/openapi/<resource>.ts, or remove it from COMPONENTS if the contract is gone.`,
      );

    expectNoProblems(
      "Registered components missing from the OpenAPI document (backend/docs/agents/validation-and-contracts.md > Swagger):",
      problems,
    );
  });
});
