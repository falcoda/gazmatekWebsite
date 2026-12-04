import "./PhotoBand.scss";

import type { CSSProperties } from "react";

import type { ContentImage } from "@/types/ContentImage";

interface PhotoBandProps {
  image: ContentImage;
  alt: string;
  title: string;
  text: string;
  /** Load the picture right away (the band is above the fold). */
  eager?: boolean;
  /**
   * `object-position` of the picture on phones, where the band is tall and
   * crops the sides (default: the same as on wide screens).
   */
  phonePosition?: string;
}

/** The band spans the viewport at every width. */
const BAND_SIZES = "100vw";

/**
 * Full-bleed photograph with its title and text over a dark gradient at the
 * bottom, at every width: on phones the picture grows and the scrim darkens so
 * the caption stays legible over it.
 */
const PhotoBand = ({
  image,
  alt,
  title,
  text,
  eager = false,
  phonePosition,
}: Readonly<PhotoBandProps>) => (
  <figure
    className="photoBand"
    style={
      phonePosition
        ? ({ "--band-phone-position": phonePosition } as CSSProperties)
        : undefined
    }
  >
    <picture>
      {image.sources?.map((source) => (
        <source
          key={source.type}
          type={source.type}
          srcSet={source.srcSet}
          sizes={BAND_SIZES}
        />
      ))}
      <img
        src={image.src}
        srcSet={image.srcSet}
        sizes={image.srcSet ? BAND_SIZES : undefined}
        alt={alt}
        width={image.width}
        height={image.height}
        loading={eager ? "eager" : "lazy"}
        // Above the fold the band is the largest paint: fetch it first.
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
      />
    </picture>
    <figcaption className="bandCaption">
      <h2 className="bandTitle">{title}</h2>
      <p className="bandText">{text}</p>
    </figcaption>
  </figure>
);

export default PhotoBand;
