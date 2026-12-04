import "./SystemsSheet.scss";

import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import ContentPhoto from "@/components/ContentPhoto/ContentPhoto";
import RibbonLine from "@/components/RibbonLine/RibbonLine";
import { RENTAL_PHOTOS } from "@/config/rentalPhotos";
import { STACK_DRAWINGS } from "@/config/stackDrawings";
import { SOUND_SYSTEMS, SYSTEM_SIZE } from "@/config/systems";
import { translateList } from "@/i18n/translateList";
import type { ContentImage } from "@/types/ContentImage";

import SectionHeading from "../SectionHeading/SectionHeading";
import SystemCard from "./SystemCard/SystemCard";

interface PhotoCopy {
  title?: string;
  caption: string;
  alt: string;
}

/** Close-ups of the JMOD 2.0, paired by position with `macro.photos`. */
const MACRO_PHOTOS: readonly ContentImage[] = [
  RENTAL_PHOTOS.jmodAngle,
  RENTAL_PHOTOS.jmodSideWhite,
  RENTAL_PHOTOS.jmodPairAngleRed,
];

/** The systems in use, paired by position with `field.photos`. */
const FIELD_PHOTOS: readonly ContentImage[] = [
  RENTAL_PHOTOS.stackFrontBlue,
  RENTAL_PHOTOS.stacksCourtyard,
  RENTAL_PHOTOS.stackClub,
  RENTAL_PHOTOS.stackCitySquare,
];

/**
 * "Sound systems", the spec sheet band: one card per system (data from
 * `config/systems.ts`), close-ups of the JMOD 2.0 heads and the systems in the
 * field. The scroll line passes behind the cards and the close-ups.
 */
const SystemsSheet = () => {
  const { t } = useTranslation();
  const titleId = useId();
  const productsRef = useRef<HTMLDivElement>(null);
  const macroRef = useRef<HTMLDivElement>(null);
  const macroCopy = translateList<PhotoCopy>(t, "rentalPage.macro.photos");
  const fieldCopy = translateList<PhotoCopy>(t, "rentalPage.field.photos");
  const six = SOUND_SYSTEMS.find((system) => system.size === SYSTEM_SIZE.SIX);

  return (
    <section
      id="configurations"
      className="systemsSheet"
      aria-labelledby={titleId}
    >
      <div className="sheetWrap">
        <SectionHeading
          eyebrow={t("rentalPage.sheet.label")}
          title={t("rentalPage.sheet.title")}
          titleId={titleId}
          text={t("rentalPage.sheet.text")}
        />

        <div className="ribbonHost">
          <RibbonLine zoneRef={productsRef} zoneEndRef={macroRef} />
          <div className="sheetProducts" ref={productsRef}>
            {SOUND_SYSTEMS.map((system) => (
              <SystemCard
                key={system.size}
                system={system}
                drawing={STACK_DRAWINGS[system.size]}
              />
            ))}
          </div>

          <div className="macroGrid" ref={macroRef}>
            <div className="macroText">
              {six && (
                <p className="macroEyebrow">{t(`systems.${six.titleKey}`)}</p>
              )}
              <h3 className="macroTitle">{t("rentalPage.macro.title")}</h3>
              <p className="macroLead">{t("rentalPage.macro.text")}</p>
            </div>
            {MACRO_PHOTOS.map((image, index) => {
              const copy = macroCopy.at(index);
              return (
                <figure key={image.src}>
                  <ContentPhoto image={image} alt={copy?.alt ?? ""} />
                  <figcaption>{copy?.caption}</figcaption>
                </figure>
              );
            })}
          </div>
        </div>

        <div className="fieldPhotos">
          <p className="macroEyebrow">{t("rentalPage.field.label")}</p>
          <div className="fieldRow">
            {FIELD_PHOTOS.map((image, index) => {
              const copy = fieldCopy.at(index);
              return (
                <figure key={image.src}>
                  <div className="fieldFrame">
                    <ContentPhoto image={image} alt={copy?.alt ?? ""} />
                  </div>
                  <figcaption>
                    <b>{copy?.title}</b>
                    {copy?.caption}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default SystemsSheet;
