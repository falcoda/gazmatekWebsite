import { ServiceUnavailableError } from "@src/helpers/error/errors";
import { logger } from "@src/helpers/logger";
import type { ContactBody, ContactSubject } from "@src/schemas/contact";
import { CONTACT_SUBJECT } from "@src/schemas/contact";
import { getMailerService } from "@src/services/mailer";

const SUBJECT_LABELS: Record<ContactSubject, string> = {
  [CONTACT_SUBJECT.BOOKING]: "Booking",
  [CONTACT_SUBJECT.RENTAL]: "Equipment rental",
  [CONTACT_SUBJECT.ARTIST]: "Artist",
  [CONTACT_SUBJECT.PARTNERSHIP]: "Partnership",
  [CONTACT_SUBJECT.GENERAL]: "General",
};

const LINE_BREAKS = /[\n\r]+/g;
const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Collapses CR/LF into spaces so a value can safely land in a mail header. */
const toSingleLine = (value: string): string =>
  value.replaceAll(LINE_BREAKS, " ").trim();

const escapeHtml = (value: string): string =>
  value.replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);

/**
 * Sends the internal notification for a contact form submission. A filled
 * honeypot is silently ignored (the caller still answers 200).
 */
export default class ContactService {
  async submit(body: ContactBody): Promise<void> {
    if (body.website !== undefined && body.website.trim() !== "") {
      logger.warn("Contact form honeypot triggered, submission dropped");
      return;
    }

    const name = toSingleLine(body.name);
    const email = toSingleLine(body.email);
    const label = SUBJECT_LABELS[body.subject];

    const text = [
      `Name: ${name}`,
      `Email: ${email}`,
      `Subject: ${label}`,
      "",
      body.message,
    ].join("\n");

    const html = [
      `<p><strong>Name:</strong> ${escapeHtml(name)}</p>`,
      `<p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
      `<p><strong>Subject:</strong> ${escapeHtml(label)}</p>`,
      `<p>${escapeHtml(body.message).replaceAll(/\r?\n/g, "<br>")}</p>`,
    ].join("\n");

    try {
      await getMailerService().send({
        subject: `[Contact] ${label} - ${name}`,
        text,
        html,
        replyTo: email,
      });
    } catch (error) {
      logger.error("Contact form mail failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ServiceUnavailableError();
    }
  }
}
