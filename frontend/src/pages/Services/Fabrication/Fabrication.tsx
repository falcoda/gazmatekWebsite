import "./Fabrication.scss";

import { useId } from "react";
import { useTranslation } from "react-i18next";

import ContentPhoto from "@/components/ContentPhoto/ContentPhoto";
import { RENTAL_PHOTOS } from "@/config/rentalPhotos";
import { translateList } from "@/i18n/translateList";
import type { ContentImage } from "@/types/ContentImage";

interface PhotoCopy {
  caption: string;
  alt: string;
}

/**
 * The mosaic's pictures, paired by position with `rentalPage.built.photos`:
 * a block of four (wide, square, square, tall on the right) that leaves no
 * hole at three columns nor at two, numbered in the order they read.
 */
const MOSAIC: readonly { image: ContentImage; className: string }[] = [
  { image: RENTAL_PHOTOS.buildCutPanel, className: "wide" },
  { image: RENTAL_PHOTOS.buildHornRaw, className: "square" },
  { image: RENTAL_PHOTOS.buildRawStack, className: "square" },
  { image: RENTAL_PHOTOS.buildHornBracing, className: "tall tallRight" },
];

/**
 * "Technical know-how": the team builds and maintains its speakers. Build
 * photos show the cabinets and hands only.
 */
const Fabrication = () => {
  const { t } = useTranslation();
  const titleId = useId();
  const points = translateList<string>(t, "rentalPage.built.points");
  const photos = translateList<PhotoCopy>(t, "rentalPage.built.photos");

  return (
    <section id="fabrication" className="fabrication" aria-labelledby={titleId}>
      <div className="fabricationGrid">
        <div className="fabricationText">
          <p className="fabricationEyebrow">{t("rentalPage.built.label")}</p>
          <h2 id={titleId} className="fabricationTitle">
            {t("rentalPage.built.title")}
          </h2>
          <p className="fabricationLead">{t("rentalPage.built.text")}</p>
          <ul className="fabricationPoints">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
        <div className="mosaic">
          {MOSAIC.map((tile, index) => {
            const copy = photos.at(index);
            return (
              <figure key={tile.image.src} className={tile.className}>
                <ContentPhoto image={tile.image} alt={copy?.alt ?? ""} />
                <figcaption>
                  <b>{String(index + 1).padStart(2, "0")}</b> {copy?.caption}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Fabrication;
