import "./Services.scss";

import { useTranslation } from "react-i18next";

import SeoHead from "@/components/SeoHead/SeoHead";
import {
  RENTAL_PHOTOS,
  SYSTEM_WIDE_PHONE_POSITION,
} from "@/config/rentalPhotos";
import type { AppLanguage } from "@/i18n/config";

import Fabrication from "./Fabrication/Fabrication";
import PhotoBand from "./PhotoBand/PhotoBand";
import RentalFaq from "./RentalFaq/RentalFaq";
import RentalRequest from "./RentalRequest/RentalRequest";
import SystemAssembly from "./SystemAssembly/SystemAssembly";
import SystemsSheet from "./SystemsSheet/SystemsSheet";

/**
 * "Location": the sound system (assembly, fabrication, the configurations),
 * the questions organisers ask and the way to make a request (the contact
 * page, with the `rental` subject).
 */
const Services = () => {
  const { i18n, t } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;

  return (
    <div className="servicesPage">
      <SeoHead
        title={t("servicesPage.seoTitle")}
        description={t("servicesPage.seoDescription")}
        language={language}
      />

      <header className="rentalHero">
        <div className="heroWrap">
          <p className="heroEyebrow">{t("servicesPage.heroEyebrow")}</p>
          <h1 className="heroTitle">{t("rentalPage.title")}</h1>
          <p className="heroLead">{t("rentalPage.lead")}</p>
          <p className="heroIntro">{t("rentalPage.intro")}</p>
        </div>
      </header>

      <PhotoBand
        image={RENTAL_PHOTOS.systemWide}
        phonePosition={SYSTEM_WIDE_PHONE_POSITION}
        alt={t("rentalPage.soundHire.imageAlt")}
        title={t("rentalPage.soundHire.title")}
        text={t("rentalPage.soundHire.text")}
        eager
      />

      <SystemAssembly />
      <Fabrication />
      <SystemsSheet />
      <RentalFaq />
      <RentalRequest language={language} />
    </div>
  );
};

export default Services;
