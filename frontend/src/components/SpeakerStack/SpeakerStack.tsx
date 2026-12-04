import "./SpeakerStack.scss";

import { type PointerEvent, type Ref, useId, useMemo, useState } from "react";

import { SPEAKER_PART, type SpeakerPart } from "@/config/systems";

interface SpeakerStackProps {
  /**
   * Markup of the drawing: a `?raw` import of `src/assets/svg/systems/*.svg`
   * (line art in `currentColor`, parts in `<g data-part>`).
   */
  drawing: string;
  /** Accessible name of the drawing. */
  label: string;
  /** Part shown in the accent colour (`sub`, `mid`, `aigu` or `stand`). */
  activePart?: SpeakerPart | null;
  /** Parts faded out and lifted, as before they are put in place. */
  offParts?: readonly SpeakerPart[];
  /**
   * Called with the part the pointer lights up (hovered with a mouse or a
   * pen, tapped on a touch screen), and with `null` when it lets go.
   */
  onPartHover?: (part: SpeakerPart | null) => void;
  /**
   * Shows only this region of the drawing (`"x y width height"` in the
   * drawing's units), e.g. one stack of a pair; the rest is clipped.
   */
  viewBox?: string;
  className?: string;
  ref?: Ref<HTMLSpanElement>;
}

/** Characters React ids may hold that an SVG `url(#id)` reference cannot. */
const UNSAFE_ID_CHARACTERS = /[^\w-]/g;

const PART_SELECTOR = "[data-part]";
const PART_ATTRIBUTE = "data-part";
const TOUCH_POINTER = "touch";
const SPEAKER_PARTS: readonly string[] = Object.values(SPEAKER_PART);

const isSpeakerPart = (value: string | null): value is SpeakerPart =>
  value !== null && SPEAKER_PARTS.includes(value);

/**
 * Gives the drawing's ids a per-instance prefix (the 6 subs drawing clips its
 * columns with two `clipPath`s), so a page can show the same drawing twice,
 * and hides the inner `<svg>` from assistive technologies: the wrapper is
 * the image.
 */
const prepareMarkup = (
  drawing: string,
  prefix: string,
  viewBox?: string,
): string => {
  const markup = drawing
    .replace(/id="([^"]+)"/g, `id="${prefix}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
  return viewBox
    ? markup.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`)
    : markup;
};

/** The part of the drawing `stack` holding `target`, if there is one. */
const partAt = (stack: Element, target: EventTarget | null) => {
  if (!(target instanceof Element)) return null;
  const group = target.closest(PART_SELECTOR);
  if (!group || !stack.contains(group)) return null;
  const part = group.getAttribute(PART_ATTRIBUTE);
  return isSpeakerPart(part) ? part : null;
};

/**
 * The part whose outline box holds the point (client coordinates), the
 * smallest one where boxes overlap. The strokes are thin and the shapes have
 * no fill, so the pointer is mostly over the bare `<svg>`: like the hover
 * zones of a hover map, a part answers over its whole area.
 */
const partAtPoint = (
  stack: Element,
  x: number,
  y: number,
): SpeakerPart | null => {
  let found: SpeakerPart | null = null;
  let foundArea = Number.POSITIVE_INFINITY;
  for (const group of stack.querySelectorAll(PART_SELECTOR)) {
    const part = group.getAttribute(PART_ATTRIBUTE);
    const box = group.getBoundingClientRect();
    const area = box.width * box.height;
    const holdsPoint =
      x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    if (isSpeakerPart(part) && area > 0 && holdsPoint && area < foundArea) {
      found = part;
      foundArea = area;
    }
  }
  return found;
};

/** The part under a pointer event: the one hit, else the one around it. */
const partUnder = (
  stack: Element,
  event: { target: EventTarget | null; clientX: number; clientY: number },
) =>
  partAt(stack, event.target) ??
  partAtPoint(stack, event.clientX, event.clientY);

/**
 * A speaker stack, drawn in line art. The active part
 * lights up in the accent colour and "off" parts fade out, through CSS only
 * (`data-active`, `data-off`), so callers never touch the drawing's markup.
 * Pointing at a part of the
 * drawing lights it up too: hovering it with a mouse, or tapping it on a
 * touch screen (tapping it again, or a blank spot, turns it off; scrolling
 * is never held). The markup is a build-time asset of the app, never user
 * content.
 */
const SpeakerStack = ({
  drawing,
  label,
  activePart = null,
  offParts = [],
  onPartHover,
  viewBox,
  className = "",
  ref,
}: Readonly<SpeakerStackProps>) => {
  const prefix = `${useId().replace(UNSAFE_ID_CHARACTERS, "")}-`;
  const markup = useMemo(
    () => ({ __html: prepareMarkup(drawing, prefix, viewBox) }),
    [drawing, prefix, viewBox],
  );
  const [pointedPart, setPointedPart] = useState<SpeakerPart | null>(null);
  const [lastActivePart, setLastActivePart] = useState(activePart);

  // The caller lit another part (an item of its list): it wins over a part
  // left lit by a tap on the drawing.
  if (activePart !== lastActivePart) {
    setLastActivePart(activePart);
    if (activePart !== pointedPart) setPointedPart(null);
  }

  const pointAt = (part: SpeakerPart | null) => {
    const next = part !== null && offParts.includes(part) ? null : part;
    if (next === pointedPart) return;
    setPointedPart(next);
    onPartHover?.(next);
  };

  // Hover (mouse, pen). A touch pointer also sends these around a tap: the
  // tap itself is handled on pointer up.
  const handlePointerOver = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType === TOUCH_POINTER) return;
    pointAt(partUnder(event.currentTarget, event));
  };
  const handlePointerMove = handlePointerOver;
  const handlePointerOut = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType === TOUCH_POINTER) return;
    const stack = event.currentTarget;
    const { relatedTarget } = event;
    const stillInside =
      relatedTarget instanceof Node && stack.contains(relatedTarget);
    pointAt(
      partAt(stack, relatedTarget) ??
        (stillInside ? partAtPoint(stack, event.clientX, event.clientY) : null),
    );
  };
  // A swipe that scrolls cancels the pointer and never gets here.
  const handlePointerUp = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType !== TOUCH_POINTER) return;
    const part = partUnder(event.currentTarget, event);
    pointAt(part === pointedPart ? null : part);
  };

  const litPart = pointedPart ?? activePart;

  return (
    <span
      ref={ref}
      className={`speakerStack ${className}`.trim()}
      role="img"
      aria-label={label}
      data-active={litPart ?? undefined}
      data-off={offParts.length > 0 ? offParts.join(" ") : undefined}
      onPointerOver={handlePointerOver}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onPointerUp={handlePointerUp}
      dangerouslySetInnerHTML={markup}
    />
  );
};

export default SpeakerStack;
