import { z } from "zod";

/**
 * Reasons a visitor can pick in the website contact form. Single source of
 * truth: the Zod enum, the TS type and the OpenAPI document all derive from it.
 */
export const CONTACT_SUBJECT = {
  BOOKING: "booking",
  RENTAL: "rental",
  ARTIST: "artist",
  PARTNERSHIP: "partnership",
  GENERAL: "general",
} as const;

export type ContactSubject =
  (typeof CONTACT_SUBJECT)[keyof typeof CONTACT_SUBJECT];

const CONTACT_NAME_MAX_LENGTH = 100;
const CONTACT_MESSAGE_MIN_LENGTH = 10;
const CONTACT_MESSAGE_MAX_LENGTH = 4000;

/**
 * POST /contact - Website contact form
 * Validates: { name, email, subject, message, website }
 */
export const contactBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(
      CONTACT_NAME_MAX_LENGTH,
      `Name must be <= ${String(CONTACT_NAME_MAX_LENGTH)} characters`,
    )
    .describe("Visitor name"),
  email: z
    .string()
    .trim()
    .check(z.email("Invalid email address"))
    .describe("Visitor email, used as the reply-to of the notification"),
  subject: z
    .enum(Object.values(CONTACT_SUBJECT))
    .describe("Reason of the contact"),
  message: z
    .string()
    .trim()
    .min(
      CONTACT_MESSAGE_MIN_LENGTH,
      `Message must be at least ${String(CONTACT_MESSAGE_MIN_LENGTH)} characters`,
    )
    .max(
      CONTACT_MESSAGE_MAX_LENGTH,
      `Message must be <= ${String(CONTACT_MESSAGE_MAX_LENGTH)} characters`,
    )
    .describe("Visitor message"),
  website: z
    .string()
    .optional()
    .describe(
      "Honeypot, must stay empty: humans never see it, bots fill it. When filled the request is acknowledged but nothing is sent",
    ),
});

export type ContactBody = z.infer<typeof contactBodySchema>;

export const contactResponseSchema = z.object({
  ok: z.literal(true).describe("The request was accepted"),
});

export type ContactResponse = z.infer<typeof contactResponseSchema>;
