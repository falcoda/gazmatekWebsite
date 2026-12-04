export interface MailPayload {
  /**
   * Comma-separated recipients. Omit it to send to MAILER_DEFAULT_TO (internal
   * notifications such as a contact form sent to the team).
   */
  to?: string;
  subject: string;
  text: string;
  html?: string;
}

export interface MailerService {
  send(payload: MailPayload): Promise<void>;
  close(): Promise<void>;
}
