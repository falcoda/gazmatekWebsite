import { useState } from "react";

import type { SpeakerPart } from "@/config/systems";

/** Props of the list button of one part (`<button type="button" {...}>`). */
interface PartButtonProps {
  /** `lit` while its part is pointed at, from the list or the drawing. */
  className: string;
  "aria-pressed": boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onClick: () => void;
}

interface PartHighlight {
  /** The part the drawing lights up: the one pointed at, else the pinned one. */
  activePart: SpeakerPart | null;
  /** `SpeakerStack`'s `onPartHover`: a part of the drawing pointed at. */
  onPartHover: (part: SpeakerPart | null) => void;
  /** Props of the list button of `part`. */
  partButtonProps: (part: SpeakerPart) => PartButtonProps;
}

/**
 * The link between a speaker drawing and its equipment list (`SystemCard`): hovering or focusing an item of the list previews its part
 * of the drawing, pressing it pins the part (pressing again releases it),
 * and hovering a part of the drawing lights its items of the list.
 *
 * Releasing a pinned item also drops its preview: on a touch screen the tap
 * that releases it leaves no `mouseleave` behind, and the item would stay
 * lit while no longer pressed.
 */
const usePartHighlight = (): PartHighlight => {
  const [previewPart, setPreviewPart] = useState<SpeakerPart | null>(null);
  const [pinnedPart, setPinnedPart] = useState<SpeakerPart | null>(null);

  const clearPreview = () => {
    setPreviewPart(null);
  };

  const partButtonProps = (part: SpeakerPart): PartButtonProps => {
    const preview = () => {
      setPreviewPart(part);
    };
    return {
      className: previewPart === part ? "partButton lit" : "partButton",
      "aria-pressed": pinnedPart === part,
      onMouseEnter: preview,
      onMouseLeave: clearPreview,
      onFocus: preview,
      onBlur: clearPreview,
      onClick: () => {
        if (pinnedPart === part) {
          setPinnedPart(null);
          clearPreview();
        } else {
          setPinnedPart(part);
        }
      },
    };
  };

  return {
    activePart: previewPart ?? pinnedPart,
    onPartHover: setPreviewPart,
    partButtonProps,
  };
};

export default usePartHighlight;
