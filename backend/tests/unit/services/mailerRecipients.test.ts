jest.mock("@src/helpers/config", () => ({
  config: { mailer: { defaultTo: ["team@corp.io", "ops@corp.io"] } },
}));

import { resolveRecipients } from "@src/services/mailer/recipients";

describe("resolveRecipients", () => {
  it("uses the explicit to when provided", () => {
    expect(
      resolveRecipients({ to: "user@corp.io", subject: "s", text: "t" }),
    ).toBe("user@corp.io");
  });

  it("falls back to MAILER_DEFAULT_TO when to is omitted", () => {
    expect(resolveRecipients({ subject: "s", text: "t" })).toBe(
      "team@corp.io, ops@corp.io",
    );
  });

  it("falls back to MAILER_DEFAULT_TO when to is blank", () => {
    expect(resolveRecipients({ to: "  ", subject: "s", text: "t" })).toBe(
      "team@corp.io, ops@corp.io",
    );
  });
});
