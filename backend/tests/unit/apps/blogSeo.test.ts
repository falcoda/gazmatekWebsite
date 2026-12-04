// Unit tests for the server-side blog SEO renderer: it must inject the
// per-article <head> (title / OG / JSON-LD) AND the pre-rendered body into the
// built index.html. The post comes from CovalPress (the service read is
// stubbed). The crawler documents are covered by siteSeo.test.ts.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createBlogSeo } from "@src/apps/blogSeo";
import {
  type CovalPressPost,
  CovalPressService,
} from "@src/services/blog/covalPressService";
import type { NextFunction, Request, Response } from "express";

const covalPress = new CovalPressService({
  url: "https://cms.example.com",
  publicKey: "cp_pub_test",
  origin: "http://localhost:4001",
});
const getPost = jest.spyOn(covalPress, "getPublishedPost");

const TEMPLATE =
  '<!doctype html><html lang="en"><head><title data-ssr>Old</title>' +
  '<meta data-ssr name="description" content="Old description" /></head>' +
  '<body><div id="root"></div></body></html>';

const makeBuildDir = (withIndex = true): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blogseo-"));
  if (withIndex) {
    fs.writeFileSync(path.join(dir, "index.html"), TEMPLATE, "utf8");
  }
  return dir;
};

type ResStub = {
  status: jest.Mock;
  type: jest.Mock;
  set: jest.Mock;
  send: jest.Mock;
};

const mockRes = () => {
  const captured = { statusCode: 0, body: "" as unknown };
  const res: ResStub = {
    status: jest.fn((code: number) => {
      captured.statusCode = code;
      return res;
    }),
    type: jest.fn(() => res),
    set: jest.fn(() => res),
    send: jest.fn((payload: unknown) => {
      captured.body = payload;
      return res;
    }),
  };
  return { res: res as unknown as Response, captured };
};

const mockReq = (params: Record<string, string>): Request =>
  ({
    params,
    protocol: "https",
    get: (name: string) => (name === "host" ? "example.com" : undefined),
  }) as unknown as Request;

const publishedPost: CovalPressPost = {
  slug: "hello-world",
  language: "en",
  title: "Hello world",
  excerpt: "An intro",
  content_html: "<p>Body text</p>",
  cover_image_url: "/api/media/c.png",
  cover_image_alt: "Cover",
  meta_title: null,
  meta_description: null,
  og_image_url: null,
  author_name: "Team",
  published_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};

describe("blogSeo article rendering", () => {
  beforeEach(() => getPost.mockReset());

  it("injects the head meta, JSON-LD and pre-rendered body", async () => {
    getPost.mockResolvedValue(publishedPost);
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res, captured } = mockRes();
    const next = jest.fn() as NextFunction;

    await handleArticle(
      mockReq({ lang: "en", slug: "hello-world" }),
      res,
      next,
    );

    expect(getPost).toHaveBeenCalledWith("hello-world", "en");
    expect(next).not.toHaveBeenCalled();
    expect(captured.statusCode).toBe(200);
    const html = String(captured.body);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<title data-ssr>Hello world</title>");
    expect(html).toContain('property="og:title"');
    // CMS-relative media URLs resolve against the CMS origin, not the site's.
    expect(html).toContain(
      'property="og:image" content="https://cms.example.com/api/media/c.png"',
    );
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain("http://localhost:4001/en/blog/hello-world");
    // Pre-rendered body for non-JS crawlers, inside #root.
    expect(html).toContain('<div id="root"><article>');
    expect(html).toContain("<p>Body text</p>");
    expect(html).not.toContain("Old");
    // Head tags are marked so the SPA drops them on boot.
    expect(html).toContain("<title data-ssr>Hello world</title>");
    expect(html).toContain('<link data-ssr rel="canonical"');
    expect(html).toContain('<script data-ssr type="application/ld+json">');
  });

  it("re-sanitizes the remote HTML before inlining it", async () => {
    getPost.mockResolvedValue({
      ...publishedPost,
      content_html:
        '<p>Safe</p><script>alert(1)</script><img src="x" onerror="alert(1)">',
    });
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res, captured } = mockRes();

    await handleArticle(
      mockReq({ lang: "en", slug: "hello-world" }),
      res,
      jest.fn(),
    );

    const html = String(captured.body);
    expect(html).toContain("<p>Safe</p>");
    expect(html).not.toContain("alert(1)");
  });

  it("keeps `$` replacement patterns in the content verbatim", async () => {
    getPost.mockResolvedValue({
      ...publishedPost,
      title: "Price $& more",
      content_html: "<p>Costs $' and $1</p>",
    });
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res, captured } = mockRes();

    await handleArticle(
      mockReq({ lang: "en", slug: "hello-world" }),
      res,
      jest.fn(),
    );

    const html = String(captured.body);
    expect(html).toContain("<p>Costs $' and $1</p>");
    expect(html).toContain("<title data-ssr>Price $&amp; more</title>");
  });

  it("serves the default-language article at the root with no language prefix", async () => {
    getPost.mockResolvedValue({ ...publishedPost, language: "fr" });
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res, captured } = mockRes();
    const next = jest.fn() as NextFunction;

    // No `lang` param → the primary (default) language, served at the root.
    await handleArticle(mockReq({ slug: "hello-world" }), res, next);

    expect(next).not.toHaveBeenCalled();
    const html = String(captured.body);
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('href="http://localhost:4001/blog/hello-world"');
    expect(html).not.toContain("/fr/blog/hello-world");
  });

  it("falls through (next) for an unsupported language prefix", async () => {
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res } = mockRes();
    const next = jest.fn() as NextFunction;

    await handleArticle(mockReq({ lang: "de", slug: "x" }), res, next);

    expect(next).toHaveBeenCalled();
    expect(getPost).not.toHaveBeenCalled();
  });

  it("falls through when the slug is not a published post", async () => {
    getPost.mockResolvedValue(null);
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir());
    const { res } = mockRes();
    const next = jest.fn() as NextFunction;

    await handleArticle(mockReq({ slug: "missing" }), res, next);

    expect(next).toHaveBeenCalled();
  });

  it("picks up an index.html rewritten in place by a frontend-only deploy", async () => {
    getPost.mockResolvedValue(publishedPost);
    const buildDir = makeBuildDir();
    const { handleArticle } = createBlogSeo(covalPress, buildDir);

    const first = mockRes();
    await handleArticle(mockReq({ slug: "hello-world" }), first.res, jest.fn());
    expect(String(first.captured.body)).not.toContain("/assets/new.js");

    const indexPath = path.join(buildDir, "index.html");
    fs.writeFileSync(
      indexPath,
      TEMPLATE.replace(
        "</body>",
        '<script src="/assets/new.js"></script></body>',
      ),
      "utf8",
    );
    // Force a distinct mtime: two writes can land in the same timestamp tick.
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(indexPath, later, later);

    const second = mockRes();
    await handleArticle(
      mockReq({ slug: "hello-world" }),
      second.res,
      jest.fn(),
    );
    expect(String(second.captured.body)).toContain(
      '<script src="/assets/new.js"></script>',
    );
  });

  it("falls through once index.html is removed after being served", async () => {
    getPost.mockResolvedValue(publishedPost);
    const buildDir = makeBuildDir();
    const { handleArticle } = createBlogSeo(covalPress, buildDir);

    const first = mockRes();
    const firstNext = jest.fn() as NextFunction;
    await handleArticle(mockReq({ slug: "hello-world" }), first.res, firstNext);
    expect(firstNext).not.toHaveBeenCalled();

    fs.rmSync(path.join(buildDir, "index.html"));

    const secondNext = jest.fn() as NextFunction;
    await handleArticle(
      mockReq({ slug: "hello-world" }),
      mockRes().res,
      secondNext,
    );
    expect(secondNext).toHaveBeenCalled();
  });

  it("falls through when index.html is absent (dev)", async () => {
    getPost.mockResolvedValue(publishedPost);
    const { handleArticle } = createBlogSeo(covalPress, makeBuildDir(false));
    const { res } = mockRes();
    const next = jest.fn() as NextFunction;

    await handleArticle(mockReq({ slug: "hello-world" }), res, next);

    expect(next).toHaveBeenCalled();
  });
});
