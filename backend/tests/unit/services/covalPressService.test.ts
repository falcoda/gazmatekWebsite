// Unit tests for the read-only CovalPress client: request shape (URL, key and
// Origin headers), payload validation, pagination walk, and the "never throw"
// contract the crawler routes rely on.

import { COVALPRESS } from "@src/helpers/constants";
import { CovalPressService } from "@src/services/blog/covalPressService";

const post = {
  post_id: 1,
  slug: "hello-world",
  language: "en",
  title: "Hello world",
  excerpt: null,
  content_html: "<p>Body</p>",
  cover_image_url: null,
  cover_image_alt: null,
  meta_title: null,
  meta_description: null,
  og_image_url: null,
  author_name: null,
  published_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};

const summary = {
  slug: "hello-world",
  language: "en",
  title: "Hello world",
  excerpt: null,
  published_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};

const jsonResponse = (body: unknown, status = 200): Response =>
  Response.json(body, { status });

const makeService = (fetchImpl: jest.Mock) =>
  new CovalPressService({
    url: "https://cms.example.com",
    publicKey: "cp_pub_test",
    origin: "https://example.com",
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });

describe("CovalPressService", () => {
  it("reads a published post with the public key and the site Origin", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(jsonResponse(post));

    const result = await makeService(fetchImpl).getPublishedPost(
      "hello world",
      "en",
    );

    expect(result?.slug).toBe("hello-world");
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://cms.example.com/api/public/posts/hello%20world?language=en",
    );
    expect(init.headers).toMatchObject({
      [COVALPRESS.API_KEY_HEADER]: "cp_pub_test",
      origin: "https://example.com",
    });
  });

  it("returns null for a 404, an invalid payload, or a network failure", async () => {
    const notFound = jest.fn().mockResolvedValue(jsonResponse({}, 404));
    const invalid = jest
      .fn()
      .mockResolvedValue(jsonResponse({ ...post, title: 42 }));
    const down = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"));

    for (const fetchImpl of [notFound, invalid, down]) {
      await expect(
        makeService(fetchImpl).getPublishedPost("hello-world", "en"),
      ).resolves.toBeNull();
    }
  });

  it("walks every page when listing all posts for the sitemap", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          data: [summary],
          pagination: { page: 1, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ ...summary, slug: "second" }],
          pagination: { page: 2, totalPages: 2 },
        }),
      );

    const posts = await makeService(fetchImpl).listAllPublished("fr");

    expect(posts.map((entry) => entry.slug)).toEqual(["hello-world", "second"]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[1][0])).toContain(
      `language=fr&page=2&limit=${COVALPRESS.MAX_PAGE_SIZE}`,
    );
  });

  it("keeps the posts read before a failed page", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          data: [summary],
          pagination: { page: 1, totalPages: 3 },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({}, 500));

    const posts = await makeService(fetchImpl).listAllPublished("en");

    expect(posts).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("resolves CMS-relative media URLs against the CMS origin", () => {
    const service = makeService(jest.fn());

    expect(service.mediaUrl("/api/media/a.png")).toBe(
      "https://cms.example.com/api/media/a.png",
    );
    expect(service.mediaUrl("https://cdn.example.com/a.png")).toBe(
      "https://cdn.example.com/a.png",
    );
  });
});
