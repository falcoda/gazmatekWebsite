import type { NextFunction, Request, Response } from "express";
import express from "express";
import request from "supertest";

const sendMock = jest.fn();

jest.mock("@src/helpers/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock("@src/services/mailer", () => ({
  getMailerService: () => ({ send: sendMock, close: jest.fn() }),
}));

const validBody = {
  name: "Jane Doe",
  email: "jane@gmail.com",
  subject: "booking",
  message: "Hello, I would like to book an artist.",
  website: "",
};

const LOAD_TIMEOUT_MS = 30_000;

describe("POST /api/contact", () => {
  let app: express.Express;

  // A fresh module graph per test gives each test its own rate limit counters.
  beforeEach(async () => {
    jest.resetModules();
    sendMock.mockReset().mockResolvedValue(undefined);

    const { default: contactRouter } = await import("@src/routes/contact");
    const { ErrorHandler } = await import("@src/helpers/error/errorHandler");

    app = express();
    app.use(express.json());
    app.use("/api/contact", contactRouter);
    app.use(
      (error: Error, req: Request, res: Response, _next: NextFunction) => {
        ErrorHandler.handle(error, req, res);
      },
    );
  }, LOAD_TIMEOUT_MS);

  it("sends the notification with the visitor as reply-to", async () => {
    const response = await request(app).post("/api/contact").send(validBody);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(sendMock).toHaveBeenCalledTimes(1);
    const payload = sendMock.mock.calls[0][0] as Record<string, string>;
    expect(payload.replyTo).toBe("jane@gmail.com");
    expect(payload.to).toBeUndefined();
    expect(payload.subject).toBe("[Contact] Booking - Jane Doe");
    expect(payload.text).toContain("jane@gmail.com");
  });

  it("escapes user input in the html part", async () => {
    await request(app)
      .post("/api/contact")
      .send({ ...validBody, message: "<script>alert(1)</script> & more" })
      .expect(200);

    const payload = sendMock.mock.calls[0][0] as Record<string, string>;
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("&lt;script&gt;");
    expect(payload.html).toContain("&amp; more");
  });

  it("acknowledges a filled honeypot without sending anything", async () => {
    const response = await request(app)
      .post("/api/contact")
      .send({ ...validBody, website: "https://spam.example" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it.each([
    ["empty name", { name: " ".repeat(3) }],
    ["invalid email", { email: "not-an-email" }],
    ["unknown subject", { subject: "spam" }],
    ["short message", { message: "short" }],
    ["too long message", { message: "x".repeat(4001) }],
    ["too long name", { name: "n".repeat(101) }],
  ])("rejects an invalid body (%s)", async (_label, override) => {
    const response = await request(app)
      .post("/api/contact")
      .send({ ...validBody, ...override });

    expect(response.status).toBe(400);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("strips CR/LF from the name so it cannot inject headers", async () => {
    await request(app)
      .post("/api/contact")
      .send({ ...validBody, name: "Bob\r\nBcc: evil@gmail.com" })
      .expect(200);

    const payload = sendMock.mock.calls[0][0] as Record<string, string>;
    expect(payload.subject).not.toMatch(/[\r\n]/);
    expect(payload.subject).toBe("[Contact] Booking - Bob Bcc: evil@gmail.com");
  });

  it("rejects an email carrying a header injection attempt", async () => {
    const response = await request(app)
      .post("/api/contact")
      .send({ ...validBody, email: "a@gmail.com\r\nBcc: evil@gmail.com" });

    expect(response.status).toBe(400);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns a generic 503 when the mailer fails", async () => {
    sendMock.mockRejectedValue(new Error("smtp password wrong at host x"));

    const response = await request(app).post("/api/contact").send(validBody);

    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toContain("smtp");
  });

  it("rate limits to 5 requests per client", async () => {
    for (let i = 0; i < 5; i += 1) {
      await request(app).post("/api/contact").send(validBody).expect(200);
    }

    const response = await request(app).post("/api/contact").send(validBody);

    expect(response.status).toBe(429);
    expect(sendMock).toHaveBeenCalledTimes(5);
  });
});
