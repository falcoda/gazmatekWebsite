import { config } from "@src/helpers/config";
import type { MailPayload } from "@src/services/mailer/types";

/**
 * The recipients a mail is addressed to: its explicit `to`, or MAILER_DEFAULT_TO
 * when omitted. Returns "" when neither is set (the drivers then skip the mail).
 */
export const resolveRecipients = (payload: MailPayload): string =>
  payload.to?.trim() || config.mailer.defaultTo.join(", ");
