import "./RentalRequest.scss";

import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { PAGES } from "@/config/pages";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";

/** Subject the contact page preselects for a hire request. */
const RENTAL_SUBJECT = "rental";

interface RentalRequestProps {
  language: AppLanguage;
}

/**
 * Closing band: the hire request is made through the contact page, with the
 * `rental` subject preselected.
 */
const RentalRequest = ({ language }: Readonly<RentalRequestProps>) => {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <section id="demande" className="rentalRequest" aria-labelledby={titleId}>
      <div className="requestWrap">
        <p className="requestEyebrow">{t("rentalPage.request.label")}</p>
        <h2 id={titleId} className="requestTitle">
          {t("rentalPage.request.title")}
        </h2>
        <p className="requestText">{t("rentalPage.request.text")}</p>
        <Link
          className="requestCta"
          to={`${buildLocalizedPath(language, PAGES.contact)}?subject=${RENTAL_SUBJECT}`}
        >
          {t("rentalPage.request.button")}
        </Link>
      </div>
    </section>
  );
};

export default RentalRequest;
