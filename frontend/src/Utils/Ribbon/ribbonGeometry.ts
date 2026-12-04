/**
 * Geometry of the scroll line ("ribbon"): its own
 * 1951 x 1419 curve, flat, thick and blue, drawn while the page scrolls. The
 * ribbon only lives behind blocks of opaque cards (a "zone"), so it shows in
 * their gaps and in the page margins, never across text.
 *
 * Pure functions only: the DOM measurement lives in `hooks/useRibbonLine.ts`.
 */

/** The original line (the original line), absolute M/C. */
export const RIBBON_SOURCE_PATH =
  "M15 15.5C15 15.5 242.719 77.1383 425.922 278.319C609.124 479.499 619.353 733.751 537.213 917.387C455.073 1101.02 229.422 1165.91 119.015 1056.5C14.545 952.981 15 806.096 212.756 677.176C410.512 548.256 812.694 572.531 1041.88 689.668C1273.02 807.808 1264.46 895.985 1384.31 1002.14C1479.28 1086.26 1626.16 897.697 1776.4 979.026C1874.42 1034.24 1752.03 1148.77 1878.7 1231.57C2005.37 1314.38 1878.7 1336.4 1878.7 1403.57";

/** Coordinate space of {@link RIBBON_SOURCE_PATH}. */
export const RIBBON_SOURCE_SIZE = { width: 1951, height: 1419 } as const;

const PATH_COMMAND = { MOVE: "M", CURVE: "C" } as const;
type PathCommand = (typeof PATH_COMMAND)[keyof typeof PATH_COMMAND];

/** Points per command: a move has one, a cubic curve three. */
const POINTS_PER_COMMAND: Record<PathCommand, number> = {
  [PATH_COMMAND.MOVE]: 1,
  [PATH_COMMAND.CURVE]: 3,
};

interface PathSegment {
  command: PathCommand;
  points: readonly (readonly [number, number])[];
}

/** Stroke: 1.75 % of the viewport width, from 9 px (phone) to 26 px. */
const STROKE_RATIO = 0.0175;
const STROKE_MIN = 9;
const STROKE_MAX = 26;

/** The ribbon box runs from -8 % to 108 % of the viewport width. */
const BOX_OFFSET_RATIO = -0.08;
const BOX_WIDTH_RATIO = 1.16;

/** A zone never stretches the curve beyond 1.8 x its natural height. */
const MAX_STRETCH = 1.8;

/** Scroll window of the drawing, in viewport heights. */
const DRAW_START_RATIO = 0.85;
const DRAW_SPAN_RATIO = 0.45;

/** Share of the remaining distance the drawn length catches up per frame. */
const SCRUB_FACTOR = 0.12;
const SCRUB_EPSILON = 0.0005;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const isPathCommand = (value: string): value is PathCommand =>
  Object.values(PATH_COMMAND).some((command) => command === value);

/**
 * Splits an absolute path made of `M` and `C` commands into its points.
 * Throws on any other command: the mapping below only scales absolute points.
 */
export const parseAbsolutePath = (d: string): PathSegment[] => {
  const tokens = d.match(/[a-z]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const segments: PathSegment[] = [];
  let index = 0;

  while (index < tokens.length) {
    const command = tokens[index];
    if (!isPathCommand(command)) {
      throw new Error(`Unsupported path command "${command}"`);
    }
    index += 1;

    const points: [number, number][] = [];
    for (let point = 0; point < POINTS_PER_COMMAND[command]; point += 1) {
      const x = Number(tokens[index]);
      const y = Number(tokens[index + 1]);
      if (Number.isNaN(x) || Number.isNaN(y)) {
        throw new Error(`Missing coordinates after "${command}"`);
      }
      points.push([x, y]);
      index += 2;
    }
    segments.push({ command, points });
  }

  return segments;
};

const SOURCE_SEGMENTS = parseAbsolutePath(RIBBON_SOURCE_PATH);

/** Stroke width of the ribbon for a viewport width, in px. */
export const ribbonStrokeWidth = (viewportWidth: number): number =>
  clamp(viewportWidth * STROKE_RATIO, STROKE_MIN, STROKE_MAX);

interface RibbonHeightInput {
  /** Top of the zone's first block (page coordinates). */
  zoneTop: number;
  /** Bottom of the zone's last block (page coordinates). */
  zoneBottom: number;
  stroke: number;
  viewportWidth: number;
}

/**
 * Vertical box of the ribbon in a zone: it starts one stroke below the zone's
 * top and ends one stroke above its bottom, so its round caps stay inside,
 * and never stretches the curve beyond {@link MAX_STRETCH} x its height at the
 * box width. `top` is relative to the zone's top.
 */
export const ribbonBox = ({
  zoneTop,
  zoneBottom,
  stroke,
  viewportWidth,
}: RibbonHeightInput): { top: number; height: number } => {
  const naturalHeight =
    (viewportWidth * BOX_WIDTH_RATIO * RIBBON_SOURCE_SIZE.height) /
    RIBBON_SOURCE_SIZE.width;
  const available = zoneBottom - zoneTop - 2 * stroke;

  return {
    top: stroke,
    height: Math.max(0, Math.min(available, naturalHeight * MAX_STRETCH)),
  };
};

interface RibbonPathInput {
  viewportWidth: number;
  /** Height of the ribbon box, in px. */
  height: number;
  /** Mirror the curve horizontally (it then starts on the right). */
  flip?: boolean;
}

const formatNumber = (value: number): string =>
  String(Math.round(value * 10) / 10);

/**
 * The source curve mapped into pixels: its points are scaled independently
 * on each axis into a box from -8 % to 108 % of the viewport width and of the
 * given height. x = 0 is the viewport's left edge.
 */
export const mapRibbonPath = ({
  viewportWidth,
  height,
  flip = false,
}: RibbonPathInput): string => {
  const boxWidth = viewportWidth * BOX_WIDTH_RATIO;
  const offsetX = viewportWidth * BOX_OFFSET_RATIO;
  const scaleX = boxWidth / RIBBON_SOURCE_SIZE.width;
  const scaleY = height / RIBBON_SOURCE_SIZE.height;

  return SOURCE_SEGMENTS.map(({ command, points }) => {
    const coordinates = points.map(([x, y]) => {
      const scaledX = x * scaleX;
      const mappedX = offsetX + (flip ? boxWidth - scaledX : scaledX);
      return `${formatNumber(mappedX)} ${formatNumber(y * scaleY)}`;
    });
    return `${command}${coordinates.join(" ")}`;
  }).join("");
};

interface RibbonProgressInput {
  scrollY: number;
  viewportHeight: number;
  /** Top of the ribbon box (page coordinates). */
  top: number;
  /** Height of the ribbon box. */
  height: number;
}

/**
 * Share of the ribbon to draw (0 to 1) at a scroll position: drawing starts
 * when the box's top reaches 85 % of the viewport and ends a little after its
 * bottom has entered, so the line grows just ahead of the reader.
 */
export const ribbonProgress = ({
  scrollY,
  viewportHeight,
  top,
  height,
}: RibbonProgressInput): number =>
  clamp(
    (scrollY + viewportHeight * DRAW_START_RATIO - top) /
      (height + viewportHeight * DRAW_SPAN_RATIO),
    0,
    1,
  );

/**
 * One frame of the smoothed scrub: moves `shown` a fixed share of the way to
 * `target`, and lands on it once the gap is negligible.
 */
export const scrubTowards = (shown: number, target: number): number => {
  const gap = target - shown;
  return Math.abs(gap) < SCRUB_EPSILON ? target : shown + gap * SCRUB_FACTOR;
};
