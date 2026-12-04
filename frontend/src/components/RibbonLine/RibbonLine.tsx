import "./RibbonLine.scss";

import { type RefObject, useRef } from "react";

import useRibbonLine from "@/hooks/useRibbonLine";

interface RibbonLineProps {
  /** First block of opaque cards the ribbon passes behind. */
  zoneRef: RefObject<HTMLElement | null>;
  /** Last block of the zone, when it spans several blocks. */
  zoneEndRef?: RefObject<HTMLElement | null>;
  /** Mirror the curve (it then starts on the right). */
  flip?: boolean;
}

/**
 * The scroll line of the site: a flat blue ribbon drawn while scrolling,
 * behind the zone's cards, so it only shows in their gaps and margins.
 *
 * Render it as the first child of a `.ribbonHost` element that holds the
 * zone: the host is the positioning context and lifts its other children
 * above the ribbon. The cards of the zone must be opaque. Decorative only
 * (`aria-hidden`, no pointer events); the path is laid out in the browser.
 */
const RibbonLine = ({
  zoneRef,
  zoneEndRef,
  flip = false,
}: Readonly<RibbonLineProps>) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);

  useRibbonLine({ svgRef, pathRef, zoneRef, zoneEndRef, flip });

  return (
    <svg
      ref={svgRef}
      className="ribbonLine"
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
    >
      <path ref={pathRef} className="ribbonPath" />
    </svg>
  );
};

export default RibbonLine;
