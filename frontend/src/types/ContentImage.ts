/** Formats a picture can also be offered in, ahead of its JPEG. */
type ImageSourceType = "image/avif" | "image/webp";

/** The same renditions in another format (a `<picture>` `<source>`). */
interface ContentImageSource {
  type: ImageSourceType;
  /** `srcset` of the renditions: `"<url> <width>w, ..."`. */
  srcSet: string;
}

/**
 * A bundled picture with its intrinsic size. Passing the size to `<img>` lets
 * the browser reserve the space before a lazy image loads (no layout shift).
 */
export interface ContentImage {
  /** URL of the asset emitted by Vite. */
  src: string;
  width: number;
  height: number;
  /** `srcset` of the JPEG renditions (`src` among them). */
  srcSet?: string;
  /** The renditions in a lighter format, preferred by browsers that read it. */
  sources?: readonly ContentImageSource[];
}
