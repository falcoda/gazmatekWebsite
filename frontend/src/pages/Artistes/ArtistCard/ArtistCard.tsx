import "./ArtistCard.scss";

import { useTranslation } from "react-i18next";

import { ARTIST_FALLBACK_IMAGE } from "@/config/artistFallback";
import { buildPagePath } from "@/config/pages";
import type { ArtistProfile } from "@/content/artists";

import useAnimatedNavigate from "../../../hooks/useAnimatedNavigate";

interface ArtistCardProps {
  artist: ArtistProfile;
}

const ArtistCard = ({ artist }: ArtistCardProps) => {
  const { t } = useTranslation();
  const animatedNavigate = useAnimatedNavigate();

  const photoSrc = artist.images.portrait || ARTIST_FALLBACK_IMAGE;
  const isFallbackPhoto = !artist.images.portrait;

  const handleClick = () => {
    animatedNavigate(buildPagePath("artistDetail", { slug: artist.slug }));
  };

  return (
    <div
      className="artistCard"
      onClick={handleClick}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <div className="imageWrap">
        <img
          src={photoSrc}
          alt={artist.name}
          className={`image${isFallbackPhoto ? " imageFallback" : ""}`}
          loading="lazy"
          decoding="async"
        />
      </div>
      <h3 className="name">{artist.name}</h3>
      <dl className="specs">
        <div>
          <dt>{t("artists.styleLabel")}</dt>
          <dd>{artist.styles[0] ?? "-"}</dd>
        </div>
        <div>
          <dt>{t("artists.statusLabel")}</dt>
          <dd>
            {artist.isResident ? t("artists.resident") : t("artists.guest")}
          </dd>
        </div>
        <div>
          <dt>{t("artists.discover")}</dt>
          <dd className="go">→</dd>
        </div>
      </dl>
    </div>
  );
};

export default ArtistCard;
