// End-to-end check that the SEO routes are wired into the real Express app
// BEFORE express.static and the SPA catch-all: the server-rendered blog article
// (title / OG / JSON-LD + pre-rendered body) for /<lang>/blog/<slug>, the
// build-time pre-rendered pages listed in seo-manifest.json, and the crawler
// documents (robots.txt, llms.txt).

// The CovalPress service is swapped for a real instance backed by a fake fetch,
// so the real read path (URL building, payload validation) runs end to end.
jest.mock("@src/services/blog/covalPressService", () => {
  const actual = jest.requireActual(
    "@src/services/blog/covalPressService",
  ) as typeof CovalPressServiceModule;
  const post = {
    post_id: 1,
    slug: "hello-world",
    language: "en",
    title: "Hello world",
    excerpt: "An intro",
    content_html: "<p>Real body served to crawlers</p>",
    cover_image_url: "https://cdn.example.com/cover.png",
    cover_image_alt: "Cover",
    meta_title: null,
    meta_description: null,
    og_image_url: null,
    author_name: "Team",
    published_at: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-02T00:00:00.000Z",
  };
  const fakeFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    return url.startsWith(
      "https://cms.example.com/api/public/posts/hello-world?",
    )
      ? Response.json(post, { status: 200 })
      : new Response("{}", { status: 404 });
  }) as typeof fetch;
  const service = new actual.CovalPressService({
    url: "https://cms.example.com",
    publicKey: "cp_pub_test",
    origin: "https://example.com",
    fetchImpl: fakeFetch,
  });
  return { ...actual, getCovalPressService: () => service };
});

import fs from "node:fs";
import path from "node:path";

import { createApp } from "@src/apps/createApp";
import type * as CovalPressServiceModule from "@src/services/blog/covalPressService";
import request from "supertest";

// createApp serves the SPA + SEO routes from `${process.cwd()}/build`.
const buildDir = path.join(process.cwd(), "build");
const indexFile = path.join(buildDir, "index.html");
const manifestFile = path.join(buildDir, "seo-manifest.json");
const prerenderedDir = path.join(buildDir, "prerendered");
let createdBuildDir = false;

beforeAll(() => {
  if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir, { recursive: true });
    createdBuildDir = true;
  }
  fs.writeFileSync(
    indexFile,
    '<!doctype html><html lang="en"><head><title>SPA</title></head>' +
      '<body><div id="root"></div><script src="/app.js"></script></body></html>',
    "utf8",
  );
  fs.mkdirSync(prerenderedDir, { recursive: true });
  fs.writeFileSync(
    path.join(prerenderedDir, "index.html"),
    "<!doctype html><html><head><title>Accueil</title></head>" +
      '<body><div id="root"><h1>Pre-rendered home</h1></div></body></html>',
    "utf8",
  );
  fs.writeFileSync(
    manifestFile,
    JSON.stringify({
      version: 1,
      site: {
        name: "My App",
        url: "https://example.com",
        description: "Site description",
        defaultLanguage: "fr",
      },
      pages: [
        {
          page: "main",
          language: "fr",
          path: "/",
          file: "prerendered/index.html",
          title: "Accueil",
          description: "Description FR",
          alternates: { fr: "/", en: "/en/" },
        },
      ],
      disallow: ["/login"],
    }),
    "utf8",
  );
});

afterAll(() => {
  if (createdBuildDir) {
    fs.rmSync(buildDir, { recursive: true, force: true });
  } else {
    fs.rmSync(indexFile, { force: true });
    fs.rmSync(manifestFile, { force: true });
    fs.rmSync(prerenderedDir, { recursive: true, force: true });
  }
});

describe("blog SEO route (end-to-end through createApp)", () => {
  const app = createApp();

  it("server-renders the article document for /en/blog/:slug", async () => {
    const res = await request(app).get("/en/blog/hello-world");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");

    const html = res.text;
    // Per-article <head>
    expect(html).toContain("<title data-ssr>Hello world</title>");
    expect(html).toContain(
      '<meta data-ssr name="description" content="An intro"',
    );
    expect(html).toMatch(
      /<link data-ssr rel="canonical" href="http:\/\/[^"]*\/en\/blog\/hello-world"/,
    );
    expect(html).toContain(
      '<meta data-ssr property="og:type" content="article"',
    );
    expect(html).toContain('property="og:image"');
    expect(html).toContain('"@type":"BlogPosting"');
    // Pre-rendered body inside #root (visible without JS)
    expect(html).toContain('<div id="root"><article>');
    expect(html).toContain("<p>Real body served to crawlers</p>");
    // The SPA script tag survives, so the app still hydrates for users
    expect(html).toContain('src="/app.js"');
    // The template's placeholder title is gone
    expect(html).not.toContain("<title>SPA</title>");
  });

  it("serves the new index.html after a frontend-only deploy rewrites it", async () => {
    const original = fs.readFileSync(indexFile, "utf8");
    try {
      fs.writeFileSync(
        indexFile,
        original.replace("/app.js", "/app-v2.js"),
        "utf8",
      );
      // Force a distinct mtime: two writes can land in the same timestamp tick.
      const later = new Date(Date.now() + 60_000);
      fs.utimesSync(indexFile, later, later);

      const res = await request(app).get("/en/blog/hello-world");

      expect(res.status).toBe(200);
      expect(res.text).toContain('src="/app-v2.js"');
      expect(res.text).not.toContain('src="/app.js"');
    } finally {
      fs.writeFileSync(indexFile, original, "utf8");
    }
  });

  it("301-redirects a default-language-prefixed article URL to the unprefixed canonical", async () => {
    const res = await request(app).get("/fr/blog/hello-world").redirects(0);

    expect(res.status).toBe(301);
    expect(res.headers["location"]).toBe("/blog/hello-world");
  });

  it("falls through to the SPA shell for an article CovalPress does not know", async () => {
    const res = await request(app).get("/en/blog/missing");

    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>SPA</title>");
  });

  it("still serves the bare SPA shell for a non-blog route", async () => {
    const res = await request(app).get("/some/spa/route");
    expect(res.status).toBe(200);
    expect(res.text).toContain('<div id="root"></div>');
    expect(res.text).toContain("<title>SPA</title>");
  });

  it("serves the pre-rendered document for a manifest page instead of the shell", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(res.text).toContain("<h1>Pre-rendered home</h1>");
    expect(res.text).not.toContain("<title>SPA</title>");
  });

  it("serves robots.txt with the manifest's disallow rules", async () => {
    const res = await request(app).get("/robots.txt");

    expect(res.status).toBe(200);
    // Explicit charset: without it browsers decode as Windows-1252 (mojibake).
    expect(res.headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(res.text).toContain("Disallow: /login");
    expect(res.text).toMatch(/Sitemap: http:\/\/[^\s]+\/sitemap\.xml/);
  });
});
