/**
 * Swagger / OpenAPI Helper Tests
 *
 * The spec is now schema-first: `buildSwaggerSpec()` builds an OpenAPI 3.1
 * document from the Zod schemas + typed path declarations in `src/openapi/`.
 * These tests exercise that real builder (no `swagger-jsdoc`).
 */

import { buildSwaggerSpec } from "@src/helpers/swagger";

describe("Swagger Helper", () => {
  const spec = buildSwaggerSpec() as Record<string, any>;

  it("generates an OpenAPI 3.1 document", () => {
    expect(spec).toBeDefined();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info).toBeDefined();
    expect(spec.info.title).toBeDefined();
    expect(spec.info.version).toBeDefined();
  });

  it("includes servers configuration", () => {
    expect(Array.isArray(spec.servers)).toBe(true);
    expect(spec.servers.length).toBeGreaterThan(0);
  });

  it("declares paths and Zod-derived component schemas", () => {
    expect(Object.keys(spec.paths).length).toBeGreaterThan(0);
    expect(spec.components.schemas).toBeDefined();
    // A couple of known contracts must be present, by their stable names.
    expect(spec.components.schemas.MeResponse).toBeDefined();
    expect(spec.components.schemas.RegisterBody).toBeDefined();
  });

  it("generates valid JSON from the spec", () => {
    expect(() => JSON.stringify(spec)).not.toThrow();
  });

  it("declares the security schemes", () => {
    const schemes = spec.components.securitySchemes;
    expect(schemes).toBeDefined();
    expect(schemes.bearerAuth).toBeDefined();
    expect(schemes.apiKeyAuth).toBeDefined();
    expect(schemes.cookieAuth).toBeDefined();
  });
});
