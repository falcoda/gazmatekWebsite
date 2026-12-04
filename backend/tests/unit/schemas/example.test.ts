import {
  createExampleBodySchema,
  deleteExampleBodySchema,
  exampleByIdParamsSchema,
  listExamplesQuerySchema,
  updateExampleBodySchema,
} from "@src/schemas/example";

describe("createExampleBodySchema", () => {
  it("accepts a valid body with only name", () => {
    expect(() =>
      createExampleBodySchema.parse({ name: "hello" }),
    ).not.toThrow();
  });

  it("accepts a valid body with name and description", () => {
    expect(() =>
      createExampleBodySchema.parse({ name: "hello", description: "desc" }),
    ).not.toThrow();
  });

  it("accepts null description", () => {
    expect(() =>
      createExampleBodySchema.parse({ name: "hello", description: null }),
    ).not.toThrow();
  });

  it("rejects a missing name", () => {
    expect(() => createExampleBodySchema.parse({})).toThrow();
  });

  it("rejects an empty name after trimming", () => {
    expect(() =>
      createExampleBodySchema.parse({ name: " ".repeat(3) }),
    ).toThrow();
  });

  it("rejects an empty description string", () => {
    expect(() =>
      createExampleBodySchema.parse({ name: "ok", description: "  " }),
    ).toThrow();
  });
});

describe("updateExampleBodySchema", () => {
  it("accepts a body with numeric example_id and a name", () => {
    expect(() =>
      updateExampleBodySchema.parse({ example_id: 1, name: "updated" }),
    ).not.toThrow();
  });

  it("rejects a string example_id (ids are numbers)", () => {
    expect(() =>
      updateExampleBodySchema.parse({ example_id: "abc", name: "ok" }),
    ).toThrow();
  });

  it("accepts a body with only example_id (name and description optional)", () => {
    expect(() =>
      updateExampleBodySchema.parse({ example_id: 5 }),
    ).not.toThrow();
  });

  it("rejects a missing example_id", () => {
    expect(() => updateExampleBodySchema.parse({ name: "ok" })).toThrow();
  });

  it("rejects a zero example_id (not positive)", () => {
    expect(() =>
      updateExampleBodySchema.parse({ example_id: 0, name: "ok" }),
    ).toThrow();
  });

  it("rejects an empty string example_id", () => {
    expect(() =>
      updateExampleBodySchema.parse({ example_id: "", name: "ok" }),
    ).toThrow();
  });
});

describe("deleteExampleBodySchema", () => {
  it("accepts a valid numeric example_id", () => {
    expect(() =>
      deleteExampleBodySchema.parse({ example_id: 5 }),
    ).not.toThrow();
  });

  it("rejects a string example_id", () => {
    expect(() =>
      deleteExampleBodySchema.parse({ example_id: "abc" }),
    ).toThrow();
  });

  it("rejects a missing example_id", () => {
    expect(() => deleteExampleBodySchema.parse({})).toThrow();
  });

  it("rejects a negative numeric example_id", () => {
    expect(() => deleteExampleBodySchema.parse({ example_id: -1 })).toThrow();
  });
});

describe("exampleByIdParamsSchema", () => {
  it("coerces the numeric path segment to a number", () => {
    expect(exampleByIdParamsSchema.parse({ id: "42" })).toEqual({ id: 42 });
  });

  it("rejects a missing id", () => {
    expect(() => exampleByIdParamsSchema.parse({})).toThrow();
  });

  it("rejects a non-numeric id", () => {
    expect(() => exampleByIdParamsSchema.parse({ id: "abc" })).toThrow();
  });

  it("rejects a zero or fractional id", () => {
    expect(() => exampleByIdParamsSchema.parse({ id: "0" })).toThrow();
    expect(() => exampleByIdParamsSchema.parse({ id: "1.5" })).toThrow();
  });
});

describe("listExamplesQuerySchema", () => {
  it("applies defaults of page=1 and limit=20 when omitted", () => {
    expect(listExamplesQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it("coerces numeric strings to numbers", () => {
    expect(listExamplesQuerySchema.parse({ page: "2", limit: "10" })).toEqual({
      page: 2,
      limit: 10,
    });
  });

  it("accepts limit at the maximum of 100", () => {
    expect(() => listExamplesQuerySchema.parse({ limit: 100 })).not.toThrow();
  });

  it("rejects a limit above 100 instead of silently clamping", () => {
    expect(() => listExamplesQuerySchema.parse({ limit: 101 })).toThrow();
  });

  it("rejects a non-positive page", () => {
    expect(() => listExamplesQuerySchema.parse({ page: 0 })).toThrow();
  });
});

/**
 * EDGE CASE TESTS
 * These tests cover boundary conditions and uncommon scenarios
 */
describe("Schema Edge Cases", () => {
  describe("createExampleBodySchema - field length limits", () => {
    it("accepts name at maximum length (255 chars)", () => {
      const longName = "a".repeat(255);
      expect(() =>
        createExampleBodySchema.parse({ name: longName }),
      ).not.toThrow();
    });

    it("rejects name exceeding maximum length", () => {
      const tooLongName = "a".repeat(256);
      expect(() =>
        createExampleBodySchema.parse({ name: tooLongName }),
      ).toThrow();
    });

    it("accepts very long description", () => {
      const longDescription = "word ".repeat(1000); // ~5000 chars
      expect(() =>
        createExampleBodySchema.parse({
          name: "ok",
          description: longDescription,
        }),
      ).not.toThrow();
    });

    it("handles whitespace correctly - trims before validation", () => {
      expect(() =>
        createExampleBodySchema.parse({ name: "   hello   " }),
      ).not.toThrow();
    });
  });

  describe("updateExampleBodySchema - partial updates", () => {
    it("rejects a numeric string example_id (JSON ids are numbers)", () => {
      expect(() =>
        updateExampleBodySchema.parse({ example_id: "123", name: "updated" }),
      ).toThrow();
    });

    it("preserves all optional fields as undefined when not provided", () => {
      const result = updateExampleBodySchema.parse({ example_id: 1 });
      expect(result.name).toBeUndefined();
      expect(result.description).toBeUndefined();
    });

    it("allows partial updates with only name changed", () => {
      const result = updateExampleBodySchema.parse({
        example_id: 1,
        name: "new name",
      });
      expect(result.name).toBe("new name");
      expect(result.description).toBeUndefined();
    });

    it("allows partial updates with only description changed", () => {
      const result = updateExampleBodySchema.parse({
        example_id: 1,
        description: "new description",
      });
      expect(result.name).toBeUndefined();
      expect(result.description).toBe("new description");
    });
  });

  describe("deleteExampleBodySchema - numeric boundaries", () => {
    it("accepts large positive example_id", () => {
      expect(() =>
        deleteExampleBodySchema.parse({
          example_id: 999_999_999,
        }),
      ).not.toThrow();
    });

    it("rejects example_id of 0 (not positive)", () => {
      expect(() => deleteExampleBodySchema.parse({ example_id: 0 })).toThrow();
    });

    it("rejects negative example_id", () => {
      expect(() => deleteExampleBodySchema.parse({ example_id: -5 })).toThrow();
    });

    it("rejects floating point example_id (requires integer)", () => {
      expect(() =>
        deleteExampleBodySchema.parse({
          example_id: 2.5,
        }),
      ).toThrow();
    });
  });

  describe("null and undefined handling", () => {
    it("createExampleBodySchema allows null description", () => {
      const result = createExampleBodySchema.parse({
        name: "test",
        description: null,
      });
      expect(result.description).toBeNull();
    });

    it("updateExampleBodySchema allows null description for update", () => {
      const result = updateExampleBodySchema.parse({
        example_id: 1,
        description: null,
      });
      expect(result.description).toBeNull();
    });
  });

  describe("id typing", () => {
    it("example_id rejects a numeric string in a JSON body", () => {
      expect(() =>
        deleteExampleBodySchema.parse({ example_id: "999" }),
      ).toThrow();
    });

    it("example_id rejects a non-numeric string", () => {
      expect(() =>
        deleteExampleBodySchema.parse({ example_id: "example-001" }),
      ).toThrow();
    });
  });

  describe("special characters and encoding", () => {
    it("accepts name with special characters", () => {
      expect(() =>
        createExampleBodySchema.parse({
          name: "Test & Example <Entity> 中文 🚀",
        }),
      ).not.toThrow();
    });

    it("accepts description with newlines and tabs", () => {
      expect(() =>
        createExampleBodySchema.parse({
          name: "test",
          description: "Line 1\nLine 2\tTabbed",
        }),
      ).not.toThrow();
    });

    it("accepts description with HTML-like content", () => {
      expect(() =>
        createExampleBodySchema.parse({
          name: "test",
          description: "<script>alert('test')</script>",
        }),
      ).not.toThrow();
    });
  });
});
