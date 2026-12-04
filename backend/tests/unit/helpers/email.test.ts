import {
  isReservedEmailDomain,
  partitionDeliverableRecipients,
} from "@src/helpers/email";

describe("isReservedEmailDomain", () => {
  it.each([
    "user@example.com",
    "USER@EXAMPLE.COM",
    "user@example.net",
    "user@example.org",
    "user@mx.example.com",
    "user@host.test",
    "user@thing.invalid",
    "user@machine.localhost",
    "user@my.example",
  ])("flags reserved address %s", (address) => {
    expect(isReservedEmailDomain(address)).toBe(true);
  });

  it.each([
    "user@gmail.com",
    "user@aksarasystems.com",
    "user@example.io",
    "user@examples.com",
    "user@notexample.com",
  ])("accepts deliverable address %s", (address) => {
    expect(isReservedEmailDomain(address)).toBe(false);
  });

  it("returns false for a malformed address with no domain", () => {
    expect(isReservedEmailDomain("not-an-email")).toBe(false);
  });
});

describe("partitionDeliverableRecipients", () => {
  it("splits a comma-separated list into deliverable and skipped", () => {
    const result = partitionDeliverableRecipients(
      "real@gmail.com, demo@example.com , another@aksarasystems.com",
    );

    expect(result.deliverable).toEqual([
      "real@gmail.com",
      "another@aksarasystems.com",
    ]);
    expect(result.skipped).toEqual(["demo@example.com"]);
  });

  it("returns an empty deliverable list when every recipient is reserved", () => {
    const result = partitionDeliverableRecipients(
      "a@example.com,b@example.org",
    );

    expect(result.deliverable).toEqual([]);
    expect(result.skipped).toEqual(["a@example.com", "b@example.org"]);
  });

  it("ignores blank segments", () => {
    const result = partitionDeliverableRecipients("real@gmail.com, ,");

    expect(result.deliverable).toEqual(["real@gmail.com"]);
    expect(result.skipped).toEqual([]);
  });
});
