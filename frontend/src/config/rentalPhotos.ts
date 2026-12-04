import build26CutPanel from "@/assets/img/rental/build26-cut-panel.jpg";
import build26HornBracing from "@/assets/img/rental/build26-horn-bracing.jpg";
import build26HornRaw from "@/assets/img/rental/build26-horn-raw.jpg";
import build26RawStack from "@/assets/img/rental/build26-raw-stack.jpg";
import ftk26StacksFabriek from "@/assets/img/rental/ftk26-stacks-fabriek.jpg";
import ftk26SystemWide from "@/assets/img/rental/ftk26-system-wide.jpg";
import ftk26SystemWide640Avif from "@/assets/img/rental/ftk26-system-wide-640.avif";
import ftk26SystemWide640 from "@/assets/img/rental/ftk26-system-wide-640.jpg";
import ftk26SystemWide960Avif from "@/assets/img/rental/ftk26-system-wide-960.avif";
import ftk26SystemWide960 from "@/assets/img/rental/ftk26-system-wide-960.jpg";
import ftk26SystemWide1600Avif from "@/assets/img/rental/ftk26-system-wide-1600.avif";
import ftk26SystemWide2560Avif from "@/assets/img/rental/ftk26-system-wide-2560.avif";
import ftk26SystemWide2560 from "@/assets/img/rental/ftk26-system-wide-2560.jpg";
import insolent26StackClub from "@/assets/img/rental/insolent26-stack-club.jpg";
import newtopAngle from "@/assets/img/rental/newtop-angle.jpg";
import newtopSideWhite from "@/assets/img/rental/newtop-side-white.jpg";
import newtopsPairAngleRed from "@/assets/img/rental/newtops-pair-angle-red.jpg";
import stackCitySquare from "@/assets/img/rental/stack-city-square.jpg";
import stack26FrontBlue from "@/assets/img/rental/stack26-front-blue.jpg";
import type { ContentImage } from "@/types/ContentImage";

/** A `srcset` value from `[url, width]` renditions. */
const toSrcSet = (renditions: readonly (readonly [string, number])[]): string =>
  renditions.map(([url, width]) => `${url} ${String(width)}w`).join(", ");

/**
 * Photographs of the sound system, its construction and its use, with their
 * intrinsic size. Construction shots show cabinets and hands only. Their
 * alternative texts live in the translation files (`rentalPage`).
 */
export const RENTAL_PHOTOS = {
  // The whole 12 subs system from afar, a wall each side of the booth: the
  // full-bleed band of the page, in JPEG and AVIF renditions.
  systemWide: {
    src: ftk26SystemWide,
    width: 1600,
    height: 1066,
    srcSet: toSrcSet([
      [ftk26SystemWide640, 640],
      [ftk26SystemWide960, 960],
      [ftk26SystemWide, 1600],
      [ftk26SystemWide2560, 2560],
    ]),
    sources: [
      {
        type: "image/avif",
        srcSet: toSrcSet([
          [ftk26SystemWide640Avif, 640],
          [ftk26SystemWide960Avif, 960],
          [ftk26SystemWide1600Avif, 1600],
          [ftk26SystemWide2560Avif, 2560],
        ]),
      },
    ],
  },
  buildCutPanel: { src: build26CutPanel, width: 1200, height: 800 },
  buildHornBracing: { src: build26HornBracing, width: 800, height: 1200 },
  buildHornRaw: { src: build26HornRaw, width: 900, height: 900 },
  buildRawStack: { src: build26RawStack, width: 900, height: 900 },
  jmodAngle: { src: newtopAngle, width: 900, height: 1200 },
  jmodSideWhite: { src: newtopSideWhite, width: 750, height: 1000 },
  jmodPairAngleRed: { src: newtopsPairAngleRed, width: 750, height: 1000 },
  stackFrontBlue: { src: stack26FrontBlue, width: 900, height: 1200 },
  stacksCourtyard: { src: ftk26StacksFabriek, width: 666, height: 1000 },
  stackClub: { src: insolent26StackClub, width: 666, height: 1000 },
  stackCitySquare: { src: stackCitySquare, width: 750, height: 1000 },
} as const satisfies Record<string, ContentImage>;

/**
 * Where `systemWide` is anchored when a phone crops it to a tall band: the
 * left wall and the booth stay in frame.
 */
export const SYSTEM_WIDE_PHONE_POSITION = "28% 50%";
