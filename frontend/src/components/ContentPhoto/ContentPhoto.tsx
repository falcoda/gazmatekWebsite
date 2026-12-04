import type { ContentImage } from "@/types/ContentImage";

interface ContentPhotoProps {
  image: ContentImage;
  /** Text alternative; `""` for a picture the text around already says. */
  alt: string;
  /** Loads at once (a picture above the fold) instead of on approach. */
  eager?: boolean;
  className?: string;
}

/**
 * A bundled photo (`ContentImage`) as an `<img>`: its intrinsic size reserves
 * its space before it loads (no layout shift), it loads lazily unless
 * `eager`, and decodes off the main thread. When the photo also exists in a
 * lighter format (AVIF), a `<picture>` that takes no room of its own offers
 * it first.
 */
const ContentPhoto = ({
  image,
  alt,
  eager = false,
  className,
}: Readonly<ContentPhotoProps>) => {
  const img = (
    <img
      className={className}
      src={image.src}
      alt={alt}
      width={image.width}
      height={image.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );

  if (!image.sources?.length) {
    return img;
  }

  return (
    <picture style={{ display: "contents" }}>
      {image.sources.map((source) => (
        <source key={source.type} type={source.type} srcSet={source.srcSet} />
      ))}
      {img}
    </picture>
  );
};

export default ContentPhoto;
