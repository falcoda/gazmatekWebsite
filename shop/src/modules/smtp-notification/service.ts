import type {
  Logger,
  ProviderSendNotificationDTO,
  ProviderSendNotificationResultsDTO,
} from "@medusajs/framework/types";
import {
  AbstractNotificationProviderService,
  MedusaError,
} from "@medusajs/framework/utils";
import nodemailer, { type Transporter } from "nodemailer";

export type SmtpNotificationOptions = {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
};

type InjectedDependencies = {
  logger: Logger;
};

/**
 * Email channel over plain SMTP (the same MAILER_SMTP_* settings as the
 * backend's mailer). Callers render the message themselves and pass it in
 * `content` (subject, html, text): templates live with the subscribers in
 * src/lib/emails, not in the provider.
 */
class SmtpNotificationProviderService extends AbstractNotificationProviderService {
  static identifier = "smtp";

  protected readonly logger_: Logger;
  protected readonly options_: SmtpNotificationOptions;
  protected readonly transporter_: Transporter;

  static validateOptions(options: Record<string, unknown>): void {
    if (typeof options.host !== "string" || !options.host) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "SMTP notification: the host option is required (MAILER_SMTP_HOST).",
      );
    }
    if (typeof options.from !== "string" || !options.from) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "SMTP notification: the from option is required (MAILER_FROM).",
      );
    }
  }

  constructor(
    { logger }: InjectedDependencies,
    options: SmtpNotificationOptions,
  ) {
    super();
    this.logger_ = logger;
    this.options_ = options;
    this.transporter_ = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth: options.user
        ? { user: options.user, pass: options.password ?? "" }
        : undefined,
    });
  }

  async send(
    notification: ProviderSendNotificationDTO,
  ): Promise<ProviderSendNotificationResultsDTO> {
    const { content } = notification;
    if (!content?.subject || !(content.html || content.text)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `SMTP notification "${notification.template}" has no rendered content.`,
      );
    }

    const info = (await this.transporter_.sendMail({
      from: notification.from || this.options_.from,
      to: notification.to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    })) as { messageId?: string };

    this.logger_.info(
      `SMTP notification "${notification.template}" sent (${info.messageId ?? "no id"})`,
    );
    return { id: info.messageId };
  }
}

export default SmtpNotificationProviderService;
