// Unit tests for the gazmatek canonical redirects: legacy aliases, missing
// language prefix, trailing slashes, root language negotiation and the www
// host. APP_BASE_URL is http://localhost:4001 in tests, so the canonical host
// is `localhost` and `www.localhost` plays the off-host role.

import {
  canonicalPath,
  redirectMiddleware,
} from "@src/middleware/site/redirectMiddleware";
import express from "express";
import request from "supertest";

const app = express();
app.use(redirectMiddleware);
app.use((_req, res) => {
  res.send("spa");
});

describe("canonicalPath", () => {
  it.each([
    ["/artistes", "/fr/artists"],
    ["/en/artistes", "/en/artists"],
    ["/artiste/cantik", "/fr/artists/cantik"],
    ["/next-events", "/fr/events/upcoming"],
    ["/nx", "/fr/artists/n-x"],
    ["/en/moracid", "/en/artists/moracid"],
    ["/artists", "/fr/artists"],
    ["/shop", "/fr/shop"],
    ["/fr/artists/", "/fr/artists"],
    ["/fr", "/fr/"],
  ])("rewrites %s to %s", (input, expected) => {
    expect(canonicalPath(input)).toBe(expected);
  });

  it.each(["/", "/fr/", "/fr/artists", "/facebook", "/en/events/x"])(
    "leaves %s alone",
    (input) => {
      expect(canonicalPath(input)).toBeNull();
    },
  );
});

describe("redirectMiddleware", () => {
  it("negotiates the root language from Accept-Language with a 302", async () => {
    const res = await request(app)
      .get("/?utm=1")
      .set("Accept-Language", "de-DE,en-US;q=0.8");

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/en/?utm=1");
    expect(res.headers.vary).toContain("Accept-Language");
  });

  it("defaults the root to French", async () => {
    const res = await request(app).get("/");

    expect(res.headers.location).toBe("/fr/");
  });

  it("301s a legacy alias and keeps the query string", async () => {
    const res = await request(app).get("/evenements?x=1");

    expect(res.status).toBe(301);
    expect(res.headers.location).toBe("/fr/events?x=1");
  });

  it("folds the host fix into the path redirect", async () => {
    const res = await request(app)
      .get("/artistes")
      .set("X-Forwarded-Host", "www.localhost");

    expect(res.status).toBe(301);
    expect(res.headers.location).toBe("https://localhost/fr/artists");
  });

  it("301s an already canonical path off the www host", async () => {
    const res = await request(app)
      .get("/fr/artists")
      .set("Host", "www.localhost:4001");

    expect(res.status).toBe(301);
    expect(res.headers.location).toBe("https://localhost/fr/artists");
  });

  it("never redirects files, other methods or canonical pages", async () => {
    const file = await request(app).get("/robots.txt");
    const post = await request(app).post("/artistes");
    const page = await request(app).get("/fr/artists");

    expect([file.status, post.status, page.status]).toEqual([200, 200, 200]);
  });
});
