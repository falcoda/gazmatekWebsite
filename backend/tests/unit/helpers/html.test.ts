import {
  htmlToPlainText,
  sanitizeBlogHtml,
  summarizeHtml,
} from "@src/helpers/html";

describe("sanitizeBlogHtml", () => {
  it("keeps allowed tags and attributes", () => {
    const clean = sanitizeBlogHtml(
      '<h2>Title</h2><p>Body <strong>bold</strong></p><img src="https://x/y.png" alt="alt" />',
    );
    expect(clean).toContain("<h2>Title</h2>");
    expect(clean).toContain("<strong>bold</strong>");
    expect(clean).toContain('src="https://x/y.png"');
    expect(clean).toContain('alt="alt"');
  });

  it("strips <script> and event handlers", () => {
    const clean = sanitizeBlogHtml(
      '<p onclick="evil()">hi</p><script>alert(1)</script>',
    );
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("onclick");
    expect(clean).toContain("hi");
  });

  it("drops javascript: URLs but keeps safe links", () => {
    const clean = sanitizeBlogHtml(
      '<a href="javascript:alert(1)">x</a><a href="https://ok.com">y</a>',
    );
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('href="https://ok.com"');
  });

  it("adds rel=noopener on links that open a new tab", () => {
    const clean = sanitizeBlogHtml(
      '<a href="https://ok.com" target="_blank">x</a>',
    );
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it("keeps text-align on block nodes", () => {
    const clean = sanitizeBlogHtml(
      '<p style="text-align: center">centered</p>',
    );
    expect(clean).toContain("text-align:center");
  });

  it("keeps a colored <span>", () => {
    const clean = sanitizeBlogHtml(
      '<p>a <span style="color: #ff0000">red</span> word</p>',
    );
    expect(clean).toContain("<span");
    expect(clean).toContain("color:#ff0000");
  });

  it("strips disallowed style properties but keeps the safe ones", () => {
    const clean = sanitizeBlogHtml(
      '<p style="text-align: right; position: fixed; background: url(javascript:alert(1))">x</p>',
    );
    expect(clean).toContain("text-align:right");
    expect(clean).not.toContain("position");
    expect(clean).not.toContain("background");
    expect(clean).not.toContain("javascript");
  });

  it("drops an invalid (non-allowlisted) text-align value", () => {
    const clean = sanitizeBlogHtml(
      '<p style="text-align: expression(alert(1))">x</p>',
    );
    expect(clean).not.toContain("text-align");
    expect(clean).not.toContain("expression");
  });
});

describe("htmlToPlainText", () => {
  it("removes tags and collapses whitespace", () => {
    expect(htmlToPlainText("<p>Hello   <b>world</b></p>")).toBe("Hello world");
  });
});

describe("summarizeHtml", () => {
  it("returns the full text when short", () => {
    expect(summarizeHtml("<p>Short</p>")).toBe("Short");
  });

  it("truncates long text with an ellipsis", () => {
    const long = `<p>${"word ".repeat(60)}</p>`;
    const summary = summarizeHtml(long, 50);
    expect(summary.length).toBeLessThanOrEqual(50);
    expect(summary.endsWith("…")).toBe(true);
  });
});
