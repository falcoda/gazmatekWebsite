import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type RefObject, useEffect, useEffectEvent, useRef } from "react";

import { SPEAKER_PART } from "@/config/systems";

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Attribute set on the stage once the drawing may be shown. */
export const DRAWN_ATTRIBUTE = "data-drawn";

/**
 * The stack is drawn bottom-up: what stands on the floor (the subs), then the mids (with the lifting towers of the 20
 * subs, which stand on the floor and hold the heads), then the highs.
 */
const DRAW_ORDER = [
  `[data-part="${SPEAKER_PART.SUB}"]`,
  `:is([data-part="${SPEAKER_PART.MID}"], [data-kit="tower"])`,
  `[data-part="${SPEAKER_PART.HIGH}"]`,
] as const;
const SHAPES = "path, line, polyline, polygon, ellipse";

const PART_DURATION = 1.1;
const PART_STAGGER = 0.5;
const START_DELAY = 0.15;

/**
 * Seconds between the start of a group of the drawing (subs, mids, highs) and
 * the next one, on the timeline handed to `onTimeline`.
 */
export const DRAW_PART_OFFSET = 0.45;

interface StackDrawInOptions {
  /**
   * ScrollTrigger start (`"bottom 90%"`...): the drawing waits for the stage
   * to scroll that far into view, and starts at once if it already is. Left
   * out, it starts on mount (a stack in the first screen).
   */
  start?: string;
  /**
   * Draws the stack again when it changes (another drawing was mounted in
   * the stage). A replay starts at once, without waiting for the scroll,
   * even when the first drawing had not scrolled into view yet.
   */
  replayKey?: unknown;
  /**
   * Called with the draw-in timeline before it plays, so a caller can sync
   * its own steps to it (`timeline.call`). Never called with reduced motion.
   */
  onTimeline?: (timeline: gsap.core.Timeline) => void;
  /**
   * `false` leaves the stage alone (no draw-in, no `data-drawn`): for a
   * component that animates its drawing on some pages only.
   */
  enabled?: boolean;
}

const lengthOf = (shape: SVGGeometryElement): number =>
  typeof shape.getTotalLength === "function" ? shape.getTotalLength() : 0;

/**
 * Draws the speaker stack inside `stageRef` line by line: the subs, then the
 * mids, then the highs, on load or once the stage scrolls into view
 * (`start`), and again when `replayKey` changes. The stage stays hidden
 * (CSS, until it gets `data-drawn`) so the finished drawing never flashes
 * before the animation; with reduced motion it is shown complete right away.
 */
const useStackDrawIn = (
  stageRef: RefObject<HTMLElement | null>,
  { start, replayKey, onTimeline, enabled = true }: StackDrawInOptions = {},
): void => {
  const played = useRef(false);
  // The key of the first drawing: another key is a replay, even before the
  // first drawing has scrolled into view.
  const firstReplayKey = useRef(replayKey);
  const handleTimeline = useEffectEvent((timeline: gsap.core.Timeline) => {
    onTimeline?.(timeline);
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !enabled) return;

    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      stage.setAttribute(DRAWN_ATTRIBUTE, "");
      return;
    }

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ delay: START_DELAY, paused: true });
      // `restart(true)` keeps the start delay of the paused timeline.
      const play = () => {
        played.current = true;
        timeline.restart(true);
      };
      DRAW_ORDER.forEach((group, index) => {
        const shapes = gsap.utils
          .toArray<SVGGeometryElement>(
            stage.querySelectorAll(`${group} :is(${SHAPES})`),
          )
          .filter((shape) => lengthOf(shape) > 0);
        if (shapes.length === 0) return;

        gsap.set(shapes, {
          strokeDasharray: (_: number, shape: SVGGeometryElement) =>
            lengthOf(shape),
          strokeDashoffset: (_: number, shape: SVGGeometryElement) =>
            lengthOf(shape),
        });
        timeline.to(
          shapes,
          {
            strokeDashoffset: 0,
            duration: PART_DURATION,
            ease: "power2.inOut",
            stagger: { amount: PART_STAGGER },
          },
          index * DRAW_PART_OFFSET,
        );
      });
      handleTimeline(timeline);

      const isReplay = !Object.is(replayKey, firstReplayKey.current);
      if (start === undefined || played.current || isReplay) {
        play();
      } else {
        // Entering from above or, after a jump past it, from below.
        ScrollTrigger.create({
          trigger: stage,
          start,
          onToggle: (self) => {
            if (!self.isActive) return;
            self.kill();
            play();
          },
        });
      }
    }, stage);
    stage.setAttribute(DRAWN_ATTRIBUTE, "");

    return () => {
      context.revert();
    };
  }, [stageRef, start, replayKey, enabled]);
};

export default useStackDrawIn;
