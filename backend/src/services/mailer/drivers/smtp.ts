import { config } from "@src/helpers/config";
import { partitionDeliverableRecipients } from "@src/helpers/email";
import { logger } from "@src/helpers/logger";
import { resolveRecipients } from "@src/services/mailer/recipients";
import type { MailerService, MailPayload } from "@src/services/mailer/types";
import nodemailer from "nodemailer";

export class SmtpMailerService implements MailerService {
  private transporter = nodemailer.createTransport({
    host: config.mailer.smtp.host,
    port: config.mailer.smtp.port,
    secure: config.mailer.smtp.secure,
    auth:
      config.mailer.smtp.user && config.mailer.smtp.password
        ? {
            user: config.mailer.smtp.user,
            pass: config.mailer.smtp.password,
          }
        : undefined,
  });

  async send(payload: MailPayload): Promise<void> {
    const recipients = resolveRecipients(payload);

    if (!recipients) {
      logger.warn(
        "Skipping mail without recipients (no to, MAILER_DEFAULT_TO empty)",
        {
          subject: payload.subject,
        },
      );
      return;
    }

    const { deliverable, skipped } = partitionDeliverableRecipients(recipients);

    if (skipped.length > 0) {
      // Reserved domains (example.com, *.test, …) always bounce; delivering to
      // them would harm the sender reputation, so they are dropped here.
      logger.warn("Skipping mail to reserved (undeliverable) recipients", {
        skipped,
        subject: payload.subject,
      });
    }

    if (deliverable.length === 0) {
      return;
    }

    await this.transporter.sendMail({
      from: config.mailer.from,
      to: deliverable.join(", "),
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      replyTo: payload.replyTo,
    });
  }

  async close(): Promise<void> {
    this.transporter.close();
  }
}
