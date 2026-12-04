export interface MailPayload {
  /**
   * Comma-separated recipients. Omit it to send to MAILER_DEFAULT_TO (internal
   * notifications such as a contact form sent to the team).
   */
  to?: string;
  subject: string;
  text: string;
  html?: string;
  /** Optional Reply-To address (a single, already validated email). */
  replyTo?: string;
}

export interface MailerService {
  send(payload: MailPayload): Promise<void>;
  close(): Promise<void>;
}
