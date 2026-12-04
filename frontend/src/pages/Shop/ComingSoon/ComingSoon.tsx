import "./ComingSoon.scss";

import { useTranslation } from "react-i18next";
import { FiArrowRight, FiInstagram } from "react-icons/fi";
import { Link } from "react-router-dom";

import Logo from "@/assets/svg/logo.svg?react";
import { PAGES } from "@/config/pages";
import { SOCIAL_LINKS } from "@/config/socials";
import type { AppLanguage } from "@/i18n/config";
import { buildLocalizedPath } from "@/i18n/routing";

/** Shown instead of the grid while nothing is for sale yet. */
const ComingSoon = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;

  return (
    <div className="comingSoon">
      <Logo className="comingSoonMask" aria-hidden />
      <div className="comingSoonText">
        {/* Same words in FR and EN: safe for the accent-free raw font. */}
        <p className="comingSoonTitle">Coming soon</p>
        <p className="comingSoonIntro">{t("shop.comingSoonIntro")}</p>
        <div className="comingSoonActions">
          <Link
            className="primaryCta"
            to={buildLocalizedPath(language, PAGES.events)}
          >
            {t("shop.comingSoonEvents")}
            <FiArrowRight aria-hidden />
          </Link>
          <a
            className="secondaryCta"
            href={SOCIAL_LINKS.instagram}
            target="_blank"
            rel="noreferrer"
          >
            <FiInstagram aria-hidden />
            {t("shop.comingSoonInstagram")}
          </a>
        </div>
      </div>
    </div>
  );
};

export default ComingSoon;
