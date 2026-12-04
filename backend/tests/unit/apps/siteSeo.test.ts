// Unit tests for the site-wide SEO/GEO module: pre-rendered pages served from
// the frontend's seo-manifest.json, plus robots.txt, sitemap.xml and llms.txt.
// Blog posts come from CovalPress (the service reads are stubbed).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createSiteSeo } from "@src/apps/siteSeo";
import { config } from "@src/helpers/config";
import { SEO_MANIFEST_FILE } from "@src/helpers/constants";
import { CovalPressService } from "@src/services/blog/covalPressService";
import type { NextFunction, Request, Response } from "express";

const covalPress = new CovalPressService({
  url: "https://cms.example.com",
  publicKey: "cp_pub_test",
  origin: "http://localhost:4001",
});
const listAllPublished = jest.spyOn(covalPress, "listAllPublished");
const listPublished = jest.spyOn(covalPress, "listPublished");

const MANIFEST = {
  version: 1,
  generatedAt: "2026-09-15T00:00:00.000Z",
  site: {
    name: "My App",
    url: "http://localhost:4001",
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
      alternates: { en: "/en/", fr: "/" },
    },
    {
      page: "main",
      language: "en",
      path: "/en/",
      file: "prerendered/en/index.html",
      title: "Home",
      description: "Description EN",
      alternates: { en: "/en/", fr: "/" },
    },
  ],
  disallow: ["/login", "/en/login"],
};

const makeBuildDir = (manifest: unknown = MANIFEST): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "siteseo-"));
  if (manifest !== null) {
    fs.writeFileSync(
      path.join(dir, SEO_MANIFEST_FILE),
      JSON.stringify(manifest),
      "utf8",
    );
  }
  return dir;
};

type ResStub = {
  status: jest.Mock;
  type: jest.Mock;
  set: jest.Mock;
  send: jest.Mock;
  sendFile: jest.Mock;
  redirect: jest.Mock;
};

const mockRes = () => {
  const captured = { body: "" as unknown, file: "", redirect: "" };
  const res: ResStub = {
    status: jest.fn(() => res),
    type: jest.fn(() => res),
    set: jest.fn(() => res),
    send: jest.fn((payload: unknown) => {
      captured.body = payload;
      return res;
    }),
    sendFile: jest.fn((file: string) => {
      captured.file = file;
    }),
    redirect: jest.fn((_status: number, location: string) => {
      captured.redirect = location;
    }),
  };
  return { res: res as unknown as Response, captured };
};

const mockReq = (reqPath = "/", query = ""): Request =>
  ({
    path: reqPath,
    originalUrl: `${reqPath}${query}`,
    protocol: "https",
    get: (name: string) => (name === "host" ? "example.com" : undefined),
  }) as unknown as Request;

describe("siteSeo pre-rendered pages", () => {
  it("serves the pre-rendered document for a manifest path (trailing slash agnostic)", () => {
    const dir = makeBuildDir();
    const { handlePrerenderedPage } = createSiteSeo(dir, covalPress);
    const { res, captured } = mockRes();
    const next = jest.fn() as NextFunction;

    handlePrerenderedPage(mockReq("/en"), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(captured.file).toBe(path.resolve(dir, "prerendered/en/index.html"));
  });

  it("301-redirects a default-language-prefixed URL to the unprefixed one", () => {
    const { handlePrerenderedPage } = createSiteSeo(makeBuildDir(), covalPress);
    const next = jest.fn() as NextFunction;

    const blog = mockRes();
    handlePrerenderedPage(mockReq("/fr/blog", "?page=2"), blog.res, next);
    const root = mockRes();
    handlePrerenderedPage(mockReq("/fr"), root.res, next);

    expect(next).not.toHaveBeenCalled();
    expect(blog.res.redirect).toHaveBeenCalledWith(301, "/blog?page=2");
    expect(root.captured.redirect).toBe("/");
  });

  it("never turns a default-language redirect into an open redirect", () => {
    const { handlePrerenderedPage } = createSiteSeo(makeBuildDir(), covalPress);
    const next = jest.fn() as NextFunction;

    const slashes = mockRes();
    handlePrerenderedPage(
      mockReq("/fr//evil.example/phish"),
      slashes.res,
      next,
    );
    const backslash = mockRes();
    handlePrerenderedPage(
      mockReq(String.raw`/fr/\evil.example`),
      backslash.res,
      next,
    );

    expect(slashes.captured.redirect).toBe("/evil.example/phish");
    expect(backslash.captured.redirect).toBe("/evil.example");
  });

  it("falls through for a path the manifest does not list", () => {
    const { handlePrerenderedPage } = createSiteSeo(makeBuildDir(), covalPress);
    const { res } = mockRes();
    const next = jest.fn() as NextFunction;

    handlePrerenderedPage(mockReq("/login"), res, next);

    expect(next).toHaveBeenCalled();
  });

  it("falls through without a manifest, and ignores an invalid one", () => {
    const next = jest.fn() as NextFunction;
    for (const manifest of [
      null,
      {
        ...MANIFEST,
        pages: [{ ...MANIFEST.pages[0], file: "../secret.html" }],
      },
    ]) {
      const { handlePrerenderedPage } = createSiteSeo(
        makeBuildDir(manifest),
        covalPress,
      );
      handlePrerenderedPage(mockReq("/"), mockRes().res, next);
    }

    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe("siteSeo robots.txt", () => {
  afterEach(() => {
    config.seo.blockAiTraining = false;
  });

  it("disallows the API and the manifest's private pages, and links the sitemap", () => {
    const { handleRobots } = createSiteSeo(makeBuildDir(), covalPress);
    const { res, captured } = mockRes();

    handleRobots(mockReq(), res);

    const body = String(captured.body);
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Disallow: /api/");
    // The blog is read from CovalPress: no API path needs re-allowing.
    expect(body).not.toContain("Allow: /api");
    expect(body).toContain("Disallow: /en/login");
    expect(body).toContain("Sitemap: http://localhost:4001/sitemap.xml");
    expect(body).not.toContain("GPTBot");
  });

  it("blocks model-training crawlers when SEO_BLOCK_AI_TRAINING is on", () => {
    config.seo.blockAiTraining = true;
    const { handleRobots } = createSiteSeo(makeBuildDir(), covalPress);
    const { res, captured } = mockRes();

    handleRobots(mockReq(), res);

    const body = String(captured.body);
    expect(body).toMatch(/User-agent: GPTBot[\s\S]*Disallow: \/\n/);
    // AI search / answer crawlers stay allowed (they fall under `*`).
    expect(body).not.toContain("OAI-SearchBot");
  });
});

describe("siteSeo sitemap.xml", () => {
  it("lists the pre-rendered pages with hreflang alternates, then the articles", async () => {
    listAllPublished.mockImplementation((language) =>
      Promise.resolve(
        language === "en"
          ? [
              {
                slug: "hello-world",
                language: "en",
                title: "Hello world",
                excerpt: null,
                updated_at: "2026-01-01T00:00:00.000Z",
                published_at: "2026-01-01T00:00:00.000Z",
              },
            ]
          : [],
      ),
    );
    const { handleSitemap } = createSiteSeo(makeBuildDir(), covalPress);
    const { res, captured } = mockRes();

    await handleSitemap(mockReq(), res, jest.fn());

    const xml = String(captured.body);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain("<loc>http://localhost:4001/en/</loc>");
    expect(xml).toContain('hreflang="x-default" href="http://localhost:4001/"');
    expect(xml).toContain(
      "<loc>http://localhost:4001/en/blog/hello-world</loc>",
    );
    expect(xml).toContain("<lastmod>2026-01-01T00:00:00.000Z</lastmod>");
  });

  it("lists the pages only when the blog is disabled", async () => {
    listAllPublished.mockClear();
    const { handleSitemap } = createSiteSeo(makeBuildDir(), null);
    const { res, captured } = mockRes();

    await handleSitemap(mockReq(), res, jest.fn());

    const xml = String(captured.body);
    expect(xml).toContain("<loc>http://localhost:4001/en/</loc>");
    expect(xml).not.toContain("/blog/");
    expect(listAllPublished).not.toHaveBeenCalled();
  });
});

describe("siteSeo llms.txt", () => {
  it("renders the site summary, pages per language and recent articles", async () => {
    listPublished.mockImplementation((language) =>
      Promise.resolve(
        language === "en"
          ? {
              data: [
                {
                  slug: "hello-world",
                  language: "en",
                  title: "Hello [world]",
                  excerpt: "An intro",
                  published_at: "2026-01-01T00:00:00.000Z",
                  updated_at: "2026-01-01T00:00:00.000Z",
                },
              ],
              pagination: { page: 1, totalPages: 1 },
            }
          : // A failed CovalPress read degrades to "no posts", never a 500.
            null,
      ),
    );
    const { handleLlmsTxt } = createSiteSeo(makeBuildDir(), covalPress);
    const { res, captured } = mockRes();

    await handleLlmsTxt(mockReq(), res, jest.fn());

    // text/plain so browsers display it (Express adds charset=utf-8).
    expect(res.type).toHaveBeenCalledWith("text/plain");
    const body = String(captured.body);
    expect(body.startsWith("# My App\n\n> Description FR")).toBe(true);
    // Default language first.
    expect(body.indexOf("## Pages (fr)")).toBeLessThan(
      body.indexOf("## Pages (en)"),
    );
    expect(body).toContain(
      "- [Accueil](http://localhost:4001/): Description FR",
    );
    expect(body).toContain(
      "- [Hello world](http://localhost:4001/en/blog/hello-world): An intro",
    );
    expect(body).not.toContain("## Blog (fr)");
  });
});
