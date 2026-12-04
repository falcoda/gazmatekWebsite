import "./TouchDebugOverlay.scss";

import { useEffect, useRef, useState } from "react";

/**
 * On-screen touch log, for diagnosing taps that do not register on a real
 * phone (no cable, no remote debugger needed).
 *
 * Opt-in only: mounted when the URL carries `?debug=touch`, so it never shows
 * up for visitors. Remove once the search-field investigation is closed.
 *
 * The decisive column is `+Nms`: how long before the event the page last
 * scrolled. A tap that produces touchstart/touchend but no click while that
 * number is small was swallowed to stop a fling.
 */

const MAX_ENTRIES = 26;

const POINTER_EVENTS = [
  "touchstart",
  "touchend",
  "touchcancel",
  "pointerdown",
  "pointerup",
  "pointercancel",
  // WebKit builds a click out of synthetic mouse events after touchend:
  // mousemove, then mousedown, mouseup, click. Watching where that chain
  // stops says exactly why the click never arrives: notably iOS's rule that
  // a first tap which changes the page under the synthetic hover is spent
  // hovering rather than clicking.
  "mousemove",
  "mousedown",
  "mouseup",
  "click",
] as const;

const FOCUS_EVENTS = ["focusin", "focusout"] as const;

interface DebugEntry {
  id: number;
  text: string;
  kind: "click" | "focus" | "pointer";
}

/**
 * Stable per-node identity. A tap only becomes a click if the element that
 * received touchstart is still the same live node at touchend: if React
 * swaps it out in between, the browser drops the click silently. Printing an
 * id makes that swap visible.
 */
const nodeIds = new WeakMap<Element, number>();
let nextNodeId = 0;

function nodeId(element: Element): number {
  const known = nodeIds.get(element);
  if (known !== undefined) return known;

  nextNodeId += 1;
  nodeIds.set(element, nextNodeId);

  return nextNodeId;
}

function describe(element: Element | null): string {
  if (!element) return "null";

  const className =
    typeof element.className === "string" && element.className.trim()
      ? `.${element.className.trim().split(/\s+/)[0]}`
      : "";

  const detached = element.isConnected ? "" : "!DETACHED";

  return `${element.tagName.toLowerCase()}${className}#${nodeId(element)}${detached}`;
}

function pointOf(event: Event): { x: number; y: number } | null {
  if (typeof TouchEvent !== "undefined" && event instanceof TouchEvent) {
    const touch = event.touches[0] ?? event.changedTouches[0];
    return touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  if (event instanceof MouseEvent) {
    return { x: event.clientX, y: event.clientY };
  }

  return null;
}

/**
 * Copies text without navigator.clipboard, which is unavailable here: the
 * page is served over plain HTTP on the LAN, so it is not a secure context.
 * Returns false when even the fallback is refused.
 */
function copyPlainText(text: string): boolean {
  const field = document.createElement("textarea");

  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.opacity = "0";
  document.body.appendChild(field);

  field.select();
  field.setSelectionRange(0, text.length);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }

  document.body.removeChild(field);

  return copied;
}

const TouchDebugOverlay = () => {
  const [entries, setEntries] = useState<DebugEntry[]>([]);
  const [copyState, setCopyState] = useState<"idle" | "done" | "failed">(
    "idle",
  );
  const idRef = useRef(0);
  const lastScrollRef = useRef<number>(-1);
  const moveCountRef = useRef(0);

  useEffect(() => {
    // Buffered on purpose. Writing to state inside a handler would mutate the
    // DOM during WebKit's synthetic mousemove, and a DOM change at that exact
    // moment is what makes WebKit cancel the click: the panel would cause the
    // very failure it is here to observe. Entries are flushed on a timer, well
    // after the tap has been decided.
    const buffer: DebugEntry[] = [];

    const push = (text: string, kind: DebugEntry["kind"]) => {
      idRef.current += 1;
      buffer.unshift({ id: idRef.current, text, kind });
    };

    // Nor may the flush itself land inside WebKit's decision window, so it
    // holds off while a tap is being resolved.
    let lastTouchAt = 0;
    const QUIET_MS = 900;

    const flush = window.setInterval(() => {
      if (buffer.length === 0) return;
      if (performance.now() - lastTouchAt < QUIET_MS) return;
      const pending = buffer.splice(0, buffer.length);
      setEntries((previous) => [...pending, ...previous].slice(0, MAX_ENTRIES));
    }, 300);

    const onScroll = () => {
      lastScrollRef.current = performance.now();
    };

    const sinceScroll = () => {
      if (lastScrollRef.current < 0) return "still";
      return `+${Math.round(performance.now() - lastScrollRef.current)}ms`;
    };

    // scrollY straight from the engine: iOS does not always emit scroll events
    // while momentum is still running, so "time since last scroll event" alone
    // can claim the page is still when it is not.
    const position = () => `sy=${Math.round(window.scrollY)}`;

    // The panel's own buttons fire the same events; logging them would push
    // the lines being investigated off the top of the list.
    const isOwnEvent = (event: Event) =>
      event.target instanceof Element &&
      event.target.closest(".touchDebugOverlay") !== null;

    const onPointer = (event: Event) => {
      if (isOwnEvent(event)) return;

      if (event.type === "touchstart" || event.type === "touchend") {
        lastTouchAt = performance.now();
      }

      const point = pointOf(event);
      const under = point
        ? describe(document.elementFromPoint(point.x, point.y))
        : "-";
      const where = point
        ? `${Math.round(point.x)},${Math.round(point.y)}`
        : "-";

      const prevented = event.defaultPrevented ? " PREVENTED" : "";

      // WebKit suppresses the click when it decided the touch was a pan, and
      // the tell is touchmove firing between start and end: even for movement
      // too small to show up in the coordinates.
      if (event.type === "touchstart") moveCountRef.current = 0;
      const moves =
        event.type === "touchend" ? ` moves=${moveCountRef.current}` : "";

      // Which elements WebKit currently considers hovered. Reading only: a
      // write here would itself cancel the click (see the buffer above).
      const hovered =
        event.type === "mousemove"
          ? ` HOVER=[${Array.from(document.querySelectorAll(":hover"))
              .map((node) => describe(node))
              .join(" ")}]`
          : "";

      push(
        `${event.type} @${where} on=${describe(event.target as Element)} under=${under} scroll${sinceScroll()} ${position()}${moves}${prevented}${hovered}`,
        event.type === "click" ? "click" : "pointer",
      );
    };

    const onTouchMove = () => {
      moveCountRef.current += 1;
    };

    // Bubble phase on window: the last listener to run, so this reports
    // defaultPrevented after every other handler has had its say. The capture
    // pass above always reads false, which hides a late preventDefault.
    const onTouchEndLate = (event: Event) => {
      if (isOwnEvent(event)) return;
      push(
        `  [late] touchend defaultPrevented=${event.defaultPrevented}`,
        event.defaultPrevented ? "click" : "pointer",
      );
    };

    const onFocus = (event: Event) => {
      if (isOwnEvent(event)) return;

      push(
        `${event.type} -> ${describe(event.target as Element)} scroll${sinceScroll()}`,
        "focus",
      );
    };

    // Watches for the search field itself being torn out and re-created,
    // which is the other way a tap silently fails to become a click.
    const holds = (node: Node) =>
      node instanceof Element &&
      (node.matches(".searchInput") ||
        node.querySelector(".searchInput") !== null);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (Array.from(record.removedNodes).some(holds)) {
          push("*** searchInput REMOVED from the DOM", "focus");
        }
        if (Array.from(record.addedNodes).some(holds)) {
          push("*** searchInput RE-ADDED to the DOM", "focus");
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    // Header line: which browser is actually being debugged, and how the page
    // is laid out for it.
    push(
      `UA ${navigator.userAgent} | vw=${window.innerWidth} vh=${window.innerHeight} dpr=${window.devicePixelRatio}`,
      "focus",
    );

    // CustomCursor should be inert on a phone: it mounts nothing unless both
    // of these match, and it is the only thing that puts gzk* on the body.
    // Printed rather than assumed.
    push(
      `cursor hover:hover=${matchMedia("(hover: hover)").matches} pointer:fine=${matchMedia("(pointer: fine)").matches} cursorNodes=${document.querySelectorAll(".customCursorCore, .customCursorGlyph").length} body="${document.body.className}"`,
      "focus",
    );

    // touch-action and pointer-events along the whole chain above the field:
    // one restrictive value anywhere here changes how WebKit treats the tap.
    const field = document.querySelector(".searchInput");
    if (field) {
      const chain: string[] = [];
      for (let node = field; node; node = node.parentElement as Element) {
        const style = getComputedStyle(node);
        chain.push(
          `${node.tagName.toLowerCase()}:ta=${style.touchAction},pe=${style.pointerEvents}`,
        );
        if (node.tagName === "HTML") break;
      }
      push(`chain ${chain.join(" < ")}`, "focus");
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchend", onTouchEndLate);
    document.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: true,
    });

    // The on-screen keyboard shows up here, not in window.innerHeight.
    const viewport = window.visualViewport;
    const onViewport = () => {
      if (!viewport) return;
      push(
        `viewport h=${Math.round(viewport.height)} offsetTop=${Math.round(viewport.offsetTop)} scale=${viewport.scale.toFixed(2)} ${position()}`,
        "focus",
      );
    };

    viewport?.addEventListener("resize", onViewport);
    POINTER_EVENTS.forEach((type) =>
      document.addEventListener(type, onPointer, true),
    );
    FOCUS_EVENTS.forEach((type) =>
      document.addEventListener(type, onFocus, true),
    );

    return () => {
      window.clearInterval(flush);
      observer.disconnect();
      viewport?.removeEventListener("resize", onViewport);
      document.removeEventListener("touchmove", onTouchMove, true);
      window.removeEventListener("touchend", onTouchEndLate);
      window.removeEventListener("scroll", onScroll);
      POINTER_EVENTS.forEach((type) =>
        document.removeEventListener(type, onPointer, true),
      );
      FOCUS_EVENTS.forEach((type) =>
        document.removeEventListener(type, onFocus, true),
      );
    };
  }, []);

  return (
    <div className="touchDebugOverlay">
      <div className="touchDebugHeader">
        <span>touch log</span>
        <div className="touchDebugActions">
          <button
            type="button"
            className="touchDebugBtn"
            onClick={() => {
              // Oldest first: reads like a timeline once pasted.
              const text = [...entries]
                .reverse()
                .map((entry) => entry.text)
                .join("\n");

              setCopyState(copyPlainText(text) ? "done" : "failed");
              window.setTimeout(() => setCopyState("idle"), 1500);
            }}
          >
            {copyState === "done"
              ? "copié !"
              : copyState === "failed"
                ? "échec"
                : "copier"}
          </button>
          <button
            type="button"
            className="touchDebugBtn"
            onClick={() => setEntries([])}
          >
            vider
          </button>
        </div>
      </div>
      <ol className="touchDebugList">
        {entries.map((entry) => (
          <li key={entry.id} className={`touchDebugItem ${entry.kind}`}>
            {entry.text}
          </li>
        ))}
      </ol>
      {/* Selectable copy of the log, for when the button is refused. */}
      <textarea
        className="touchDebugRaw"
        readOnly
        value={[...entries]
          .reverse()
          .map((entry) => entry.text)
          .join("\n")}
      />
    </div>
  );
};

export default TouchDebugOverlay;
