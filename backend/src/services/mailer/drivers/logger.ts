import { config } from "@src/helpers/config";
import { NODE_ENV } from "@src/helpers/constants";
import { logger } from "@src/helpers/logger";
import { resolveRecipients } from "@src/services/mailer/recipients";
import type { MailerService, MailPayload } from "@src/services/mailer/types";

export class LoggerMailerService implements MailerService {
  async send(payload: MailPayload): Promise<void> {
    const to = resolveRecipients(payload);

    // In production, never log the body (text/html): it can carry a live
    // single-use password-reset token. Log only the non-sensitive envelope.
    if (config.nodeEnv === NODE_ENV.PRODUCTION) {
      logger.info("Mail emitted", {
        to,
        subject: payload.subject,
      });
      return;
    }

    // In development this driver stands in for real delivery (no SMTP is
    // configured), so log the full payload — that is how you read the reset
    // link / verification code locally. Dev logs are local and ephemeral.
    logger.info("Mail emitted", { ...payload, to });
  }

  async close(): Promise<void> {
    return;
  }
}
