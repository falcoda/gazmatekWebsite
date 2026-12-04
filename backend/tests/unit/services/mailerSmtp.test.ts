const sendMail = jest.fn().mockResolvedValue(undefined);
const closeTransport = jest.fn();

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => ({ sendMail, close: closeTransport })),
  },
}));

jest.mock("@src/helpers/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn() },
}));

describe("SmtpMailerService recipient filtering", () => {
  beforeEach(() => {
    sendMail.mockClear();
  });

  const importDriver = async () => {
    const { SmtpMailerService } =
      await import("@src/services/mailer/drivers/smtp");
    return new SmtpMailerService();
  };

  it("delivers to a real recipient", async () => {
    const service = await importDriver();

    await service.send({ to: "real@gmail.com", subject: "s", text: "t" });

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "real@gmail.com" });
  });

  it("never delivers when the only recipient is reserved", async () => {
    const service = await importDriver();

    await service.send({ to: "demo@example.com", subject: "s", text: "t" });

    expect(sendMail).not.toHaveBeenCalled();
  });

  it("delivers only to the deliverable recipients of a mixed list", async () => {
    const service = await importDriver();

    await service.send({
      to: "real@gmail.com, demo@example.com",
      subject: "s",
      text: "t",
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "real@gmail.com" });
  });

  it("skips a mail without to when MAILER_DEFAULT_TO is empty", async () => {
    const service = await importDriver();

    await service.send({ subject: "s", text: "t" });

    expect(sendMail).not.toHaveBeenCalled();
  });
});
