// Unit tests for the Open Graph documents served to social media crawlers,
// built from the frontend build's og-data.json and Vite manifest.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createBotMiddleware } from "@src/middleware/site/botMiddleware";
import express from "express";
import request from "supertest";

const BOT_UA = "facebookexternalhit/1.1";

const OG_DATA = {
  artists: [
    {
      slug: "cantik",
      titleFr: "Cantik <DJ>",
      titleEn: "Cantik DJ",
      descFr: "Bio FR",
      descEn: "Bio EN",
      imageKey: "src/assets/img/artists/cantik.jpg",
    },
    {
      slug: "butternut",
      titleFr: "Butternut",
      titleEn: "Butternut",
      descFr: "FR",
      descEn: "EN",
      imageKey: null,
    },
  ],
  events: [
    {
      slug: "shadow-2026",
      titleFr: "Shadow FR",
      titleEn: "Shadow EN",
      descFr: "Soirée",
      descEn: "Party",
      imageKey: "src/assets/img/events/shadow.jpg",
    },
  ],
};

const MANIFEST = {
  "src/assets/img/artists/cantik.jpg": { file: "assets/cantik-abc123.jpg" },
};

const makeApp = (withFiles: boolean) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "botmw-"));
  if (withFiles) {
    fs.writeFileSync(path.join(dir, "og-data.json"), JSON.stringify(OG_DATA));
    fs.mkdirSync(path.join(dir, ".vite"));
    fs.writeFileSync(
      path.join(dir, ".vite", "manifest.json"),
      JSON.stringify(MANIFEST),
    );
  }
  const app = express();
  app.use(createBotMiddleware(dir));
  app.use((_req, res) => {
    res.send("spa");
  });
  return app;
};

describe("botMiddleware", () => {
  const app = makeApp(true);

  it("serves the artist preview in the requested language, escaped", async () => {
    const res = await request(app)
      .get("/fr/artists/cantik")
      .set("User-Agent", BOT_UA);

    expect(res.type).toBe("text/html");
    expect(res.text).toContain(
      '<meta property="og:title" content="Cantik &lt;DJ&gt;" />',
    );
    expect(res.text).toContain(
      "http://localhost:4001/assets/cantik-abc123.jpg",
    );
    expect(res.text).toContain('content="fr_BE"');
  });

  it("serves the English event preview with the default image fallback", async () => {
    const res = await request(app)
      .get("/en/events/shadow-2026")
      .set("User-Agent", BOT_UA);

    expect(res.text).toContain("Shadow EN");
    expect(res.text).toContain("http://localhost:4001/shared-thumbnail.jpg");
    expect(res.text).toContain('<html lang="en">');
  });

  it("uses the default image for an artist without portrait", async () => {
    const res = await request(app)
      .get("/artists/butternut")
      .set("User-Agent", BOT_UA);

    expect(res.text).toContain("shared-thumbnail.jpg");
  });

  it.each(["/fr/events/upcoming", "/fr/artists/unknown", "/fr/about"])(
    "falls through to the SPA for %s",
    async (url) => {
      const res = await request(app).get(url).set("User-Agent", BOT_UA);

      expect(res.text).toBe("spa");
    },
  );

  it("ignores regular browsers", async () => {
    const res = await request(app)
      .get("/fr/artists/cantik")
      .set("User-Agent", "Mozilla/5.0");

    expect(res.text).toBe("spa");
  });

  it("falls through when the frontend build has no og-data.json", async () => {
    const res = await request(makeApp(false))
      .get("/fr/artists/cantik")
      .set("User-Agent", BOT_UA);

    expect(res.text).toBe("spa");
  });
});
