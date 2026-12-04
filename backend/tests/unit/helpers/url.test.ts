import { trimTrailingSlashes } from "@src/helpers/url";

describe("trimTrailingSlashes", () => {
  it("removes every trailing slash", () => {
    expect(trimTrailingSlashes("https://site.test///")).toBe(
      "https://site.test",
    );
  });

  it("keeps a value without trailing slash unchanged", () => {
    expect(trimTrailingSlashes("https://site.test/blog")).toBe(
      "https://site.test/blog",
    );
  });

  it("keeps inner slashes", () => {
    expect(trimTrailingSlashes("/fr//blog/")).toBe("/fr//blog");
  });

  it("returns an empty string for slashes only or an empty value", () => {
    expect(trimTrailingSlashes("///")).toBe("");
    expect(trimTrailingSlashes("")).toBe("");
  });

  it("stays linear on a long run of slashes followed by a character", () => {
    const value = `${"/".repeat(100_000)}x`;
    expect(trimTrailingSlashes(value)).toBe(value);
  });
});
