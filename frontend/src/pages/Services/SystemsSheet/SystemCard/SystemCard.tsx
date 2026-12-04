import "./SystemCard.scss";

import { useId } from "react";
import { useTranslation } from "react-i18next";

import SpeakerStack from "@/components/SpeakerStack/SpeakerStack";
import type { SoundSystem } from "@/config/systems";
import usePartHighlight from "@/hooks/usePartHighlight";

interface SystemCardProps {
  system: SoundSystem;
  /** Markup of the system's drawing (`config/stackDrawings.ts`). */
  drawing: string;
}

/**
 * One sound system: its drawing and its equipment list (`config/systems.ts`).
 * Hovering or focusing a speaker of the list lights its part of the drawing
 * up (pressing it keeps it lit), and hovering a part of the drawing lights
 * its speakers of the list. The audience shows only for a system that has
 * one, and an item that is not confirmed yet carries the "to be confirmed"
 * mark.
 */
const SystemCard = ({ system, drawing }: Readonly<SystemCardProps>) => {
  const { t } = useTranslation();
  const titleId = useId();
  const { activePart, onPartHover, partButtonProps } = usePartHighlight();

  return (
    <article className="systemCard" aria-labelledby={titleId}>
      <div className="systemShot">
        <SpeakerStack
          drawing={drawing}
          label={t(`systems.${system.drawingLabelKey}`)}
          activePart={activePart}
          onPartHover={onPartHover}
        />
      </div>
      <div className="systemBody">
        <h3 id={titleId} className="systemName">
          {t(`systems.${system.titleKey}`)}
        </h3>
        {system.capacityKey && (
          <p className="systemCapacity">{t(`systems.${system.capacityKey}`)}</p>
        )}
        <ul className="systemItems">
          {system.items.map((item) => {
            const label = t(`systems.${item.labelKey}`, { ...item.values });
            const { part } = item;

            return (
              <li key={item.labelKey}>
                {part ? (
                  <button type="button" {...partButtonProps(part)}>
                    {label}
                  </button>
                ) : (
                  <span>{label}</span>
                )}
                {item.confirmed === false && (
                  <span className="toBeConfirmed">
                    {t("systems.toBeConfirmed")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
};

export default SystemCard;
