import { type RefObject, useEffect } from "react";

import {
  mapRibbonPath,
  ribbonBox,
  ribbonProgress,
  ribbonStrokeWidth,
  scrubTowards,
} from "@/Utils/Ribbon/ribbonGeometry";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Delay before a resize re-lays the ribbon out (resizes come in bursts). */
const RELAYOUT_DELAY_MS = 100;

interface UseRibbonLineOptions {
  /** The `<svg>` layer: a child of the positioned element hosting the ribbon. */
  svgRef: RefObject<SVGSVGElement | null>;
  pathRef: RefObject<SVGPathElement | null>;
  /** First block of opaque cards the ribbon passes behind. */
  zoneRef: RefObject<HTMLElement | null>;
  /** Last block of the zone (defaults to the first one). */
  zoneEndRef?: RefObject<HTMLElement | null>;
  /** Mirror the curve (it then starts on the right). */
  flip: boolean;
}

/**
 * Lays the ribbon out behind its zone and draws it with the scroll.
 *
 * Everything is measured in effects (the pre-render runs on Node): the box is
 * recomputed on resize, when the page's content changes size (ResizeObserver)
 * and once the web fonts are ready. The drawn length follows the scroll with a
 * smoothed scrub; with reduced motion the ribbon is drawn whole and static.
 * The DOM is written directly, so scrolling never re-renders React.
 */
const useRibbonLine = ({
  svgRef,
  pathRef,
  zoneRef,
  zoneEndRef,
  flip,
}: UseRibbonLineOptions): void => {
  useEffect(() => {
    const svg = svgRef.current;
    const path = pathRef.current;
    const host = svg?.parentElement;
    if (!svg || !path || !host) return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    let length = 0;
    let boxTop = 0;
    let boxHeight = 0;
    let shown = reducedMotion ? 1 : 0;
    let frame = 0;
    let relayoutTimer = 0;

    const paint = () => {
      path.style.strokeDashoffset = String(length * (1 - shown));
    };

    const step = () => {
      frame = 0;
      const target = reducedMotion
        ? 1
        : ribbonProgress({
            scrollY: window.scrollY,
            viewportHeight: window.innerHeight,
            top: boxTop,
            height: boxHeight,
          });
      shown = scrubTowards(shown, target);
      paint();
      if (shown !== target) {
        frame = window.requestAnimationFrame(step);
      }
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(step);
    };

    const layout = () => {
      const zone = zoneRef.current;
      const zoneEnd = zoneEndRef?.current ?? zone;
      if (!zone || !zoneEnd) return;

      const viewportWidth = document.documentElement.clientWidth;
      const hostRect = host.getBoundingClientRect();
      const zoneRect = zone.getBoundingClientRect();
      const stroke = ribbonStrokeWidth(viewportWidth);
      const box = ribbonBox({
        zoneTop: zoneRect.top,
        zoneBottom: zoneEnd.getBoundingClientRect().bottom,
        stroke,
        viewportWidth,
      });

      boxTop = zoneRect.top + window.scrollY + box.top;
      boxHeight = box.height;
      // x = 0 of the path is the viewport's left edge, wherever the host is.
      svg.style.left = `${String(-hostRect.left)}px`;
      svg.style.top = `${String(zoneRect.top - hostRect.top + box.top)}px`;
      svg.setAttribute("width", String(viewportWidth));
      svg.setAttribute("height", String(Math.max(1, box.height)));
      path.setAttribute(
        "d",
        mapRibbonPath({ viewportWidth, height: box.height, flip }),
      );
      path.style.strokeWidth = `${String(stroke)}px`;
      length =
        typeof path.getTotalLength === "function" ? path.getTotalLength() : 0;
      path.style.strokeDasharray = `${String(length)} ${String(length)}`;
      paint();
      schedule();
    };

    const relayoutSoon = () => {
      window.clearTimeout(relayoutTimer);
      relayoutTimer = window.setTimeout(layout, RELAYOUT_DELAY_MS);
    };

    layout();

    const resizeObserver = new ResizeObserver(relayoutSoon);
    resizeObserver.observe(document.body);
    window.addEventListener("resize", relayoutSoon);
    window.addEventListener("load", relayoutSoon);
    if (!reducedMotion) {
      window.addEventListener("scroll", schedule, { passive: true });
    }
    // FontFaceSet is missing in some environments (jsdom).
    if ("fonts" in document) {
      void document.fonts.ready.then(relayoutSoon);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(relayoutTimer);
      resizeObserver.disconnect();
      window.removeEventListener("resize", relayoutSoon);
      window.removeEventListener("load", relayoutSoon);
      window.removeEventListener("scroll", schedule);
    };
  }, [svgRef, pathRef, zoneRef, zoneEndRef, flip]);
};

export default useRibbonLine;
