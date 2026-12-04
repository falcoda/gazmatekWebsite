import "./ContactForm.scss";

import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FaFacebook,
  FaInstagram,
  FaSoundcloud,
  FaYoutube,
} from "react-icons/fa";
import { useSearchParams } from "react-router-dom";

import { SOCIAL_LINKS } from "@/config/socials";
import { loggerService, LogTag } from "@/Utils/LoggerService";
import appFetch from "@/Utils/Services/Fetch/appFetch";

const CONTACT_SUBJECT = {
  BOOKING: "booking",
  RENTAL: "rental",
  ARTIST: "artist",
  PARTNERSHIP: "partnership",
  GENERAL: "general",
} as const;

type ContactSubject = (typeof CONTACT_SUBJECT)[keyof typeof CONTACT_SUBJECT];

const SUBJECTS: readonly ContactSubject[] = Object.values(CONTACT_SUBJECT);

/** Old links used `?subject=quote` for the rental quote. */
const LEGACY_SUBJECT_ALIASES: Record<string, ContactSubject> = {
  quote: CONTACT_SUBJECT.RENTAL,
};

const FORM_STATUS = {
  IDLE: "idle",
  SENDING: "sending",
  SENT: "sent",
  FAILED: "failed",
} as const;

type FormStatus = (typeof FORM_STATUS)[keyof typeof FORM_STATUS];

const MESSAGE_MIN_LENGTH = 10;
const MESSAGE_MAX_LENGTH = 4000;
const NAME_MAX_LENGTH = 100;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormValues {
  name: string;
  email: string;
  message: string;
}

type FormErrors = Partial<Record<keyof FormValues, string>>;

const SOCIAL_ITEMS = [
  {
    key: "soundcloud",
    href: SOCIAL_LINKS.soundcloud,
    Icon: FaSoundcloud,
    label: "SoundCloud",
  },
  {
    key: "instagram",
    href: SOCIAL_LINKS.instagram,
    Icon: FaInstagram,
    label: "Instagram",
  },
  {
    key: "facebook",
    href: SOCIAL_LINKS.facebook,
    Icon: FaFacebook,
    label: "Facebook",
  },
  {
    key: "youtube",
    href: SOCIAL_LINKS.youtube,
    Icon: FaYoutube,
    label: "YouTube",
  },
] as const;

const resolveSubject = (value: string | null): ContactSubject => {
  if (value && value in LEGACY_SUBJECT_ALIASES) {
    return LEGACY_SUBJECT_ALIASES[value];
  }

  return (
    SUBJECTS.find((subject) => subject === value) ?? CONTACT_SUBJECT.GENERAL
  );
};

/**
 * Contact form: sends the request to the team through the API
 * (`POST /api/contact`). The subject can be preselected with `?subject=`.
 * `website` is a honeypot field hidden from people: bots fill it, we ignore
 * their request server side.
 */
const ContactForm = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [subject, setSubject] = useState<ContactSubject>(() =>
    resolveSubject(searchParams.get("subject")),
  );
  const [values, setValues] = useState<FormValues>({
    name: "",
    email: "",
    message: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState<FormStatus>(FORM_STATUS.IDLE);

  const setValue = (field: keyof FormValues, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const name = values.name.trim();
    const message = values.message.trim();

    if (name.length === 0) next.name = t("contact.form.errors.name");
    if (!EMAIL_PATTERN.test(values.email.trim())) {
      next.email = t("contact.form.errors.email");
    }
    if (message.length < MESSAGE_MIN_LENGTH) {
      next.message = t("contact.form.errors.message", {
        count: MESSAGE_MIN_LENGTH,
      });
    }

    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (status === FORM_STATUS.SENDING) return;

    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    setStatus(FORM_STATUS.SENDING);

    try {
      const response: unknown = await appFetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          subject,
          message: values.message.trim(),
          website: honeypot,
        }),
      });

      const isSent =
        typeof response === "object" &&
        response !== null &&
        "ok" in response &&
        response.ok === true;

      if (!isSent) {
        loggerService.warn(LogTag.API, "Contact form: request was not sent");
        setStatus(FORM_STATUS.FAILED);

        return;
      }

      setStatus(FORM_STATUS.SENT);
      setValues({ name: "", email: "", message: "" });
    } catch (error) {
      loggerService.error(LogTag.API, "Contact form: request failed", error);
      setStatus(FORM_STATUS.FAILED);
    }
  };

  const isSending = status === FORM_STATUS.SENDING;

  return (
    <div className="contactBlock">
      <div className="contactBlockInner">
        <aside className="contactAside">
          <p className="contactContextText">{t("contact.contextLeft")}</p>

          <p className="contactResponseTime">
            <span className="contactResponseDot" aria-hidden="true" />
            {t("contact.responseTime")}
          </p>

          <div className="contactSocials">
            <p className="contactSocialsTitle">{t("contact.socialTitle")}</p>
            <div className="contactSocialsRow">
              {SOCIAL_ITEMS.map(({ key, href, Icon, label }) => (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`contactSocialIcon ${key}`}
                  aria-label={label}
                >
                  <Icon />
                </a>
              ))}
            </div>
          </div>
        </aside>

        {status === FORM_STATUS.SENT ? (
          <div className="contactSent" role="status">
            <p className="contactSentTitle">{t("contact.form.sentTitle")}</p>
            <p className="contactSentText">{t("contact.form.sentText")}</p>
            <button
              type="button"
              className="contactButton"
              onClick={() => setStatus(FORM_STATUS.IDLE)}
            >
              {t("contact.form.sendAnother")}
            </button>
          </div>
        ) : (
          <form className="contactForm" onSubmit={handleSubmit} noValidate>
            <fieldset className="contactSubjects">
              <legend>{t("contact.subjectsLabel")}</legend>
              <div className="contactSubjectList">
                {SUBJECTS.map((key) => (
                  <label
                    key={key}
                    className={`contactSubject${subject === key ? " active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="subject"
                      value={key}
                      checked={subject === key}
                      onChange={() => setSubject(key)}
                    />
                    <span>{t(`contact.subjects.${key}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="contactRow">
              <div className={`contactField${errors.name ? " invalid" : ""}`}>
                <label htmlFor="contact-name">{t("contact.form.name")}</label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={NAME_MAX_LENGTH}
                  value={values.name}
                  onChange={(event) => setValue("name", event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? "contact-name-error" : undefined
                  }
                />
                {errors.name && (
                  <span id="contact-name-error" className="contactError">
                    {errors.name}
                  </span>
                )}
              </div>

              <div className={`contactField${errors.email ? " invalid" : ""}`}>
                <label htmlFor="contact-email">{t("contact.form.email")}</label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={values.email}
                  onChange={(event) => setValue("email", event.target.value)}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? "contact-email-error" : undefined
                  }
                />
                {errors.email && (
                  <span id="contact-email-error" className="contactError">
                    {errors.email}
                  </span>
                )}
              </div>
            </div>

            <div className={`contactField${errors.message ? " invalid" : ""}`}>
              <label htmlFor="contact-message">
                {t("contact.form.message")}
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={6}
                maxLength={MESSAGE_MAX_LENGTH}
                value={values.message}
                onChange={(event) => setValue("message", event.target.value)}
                aria-invalid={Boolean(errors.message)}
                aria-describedby={
                  errors.message ? "contact-message-error" : undefined
                }
              />
              {errors.message && (
                <span id="contact-message-error" className="contactError">
                  {errors.message}
                </span>
              )}
            </div>

            {/* Honeypot: hidden from people and assistive tech. */}
            <div className="contactHoneypot" aria-hidden="true">
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(event) => setHoneypot(event.target.value)}
              />
            </div>

            {status === FORM_STATUS.FAILED && (
              <p className="contactFailure" role="alert">
                {t("contact.form.failed")}
              </p>
            )}

            <button
              type="submit"
              className="contactButton primary"
              disabled={isSending}
            >
              {isSending ? t("contact.form.sending") : t("contact.form.send")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ContactForm;
