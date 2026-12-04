import "./SystemAssembly.scss";

import type { gsap } from "gsap";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import SpeakerStack from "@/components/SpeakerStack/SpeakerStack";
import { STACK_DRAWINGS } from "@/config/stackDrawings";
import {
  ASSEMBLY_STEP,
  ASSEMBLY_STEPS,
  type AssemblyStep,
  getStepItems,
  SOUND_SYSTEMS,
  SYSTEM_SIZE,
  type SystemSize,
} from "@/config/systems";
import useStackDrawIn, { DRAW_PART_OFFSET } from "@/hooks/useStackDrawIn";

const STEP_COUNT = ASSEMBLY_STEPS.length;

/** The drawing starts once it is wholly in view (its bottom at 90 %). */
const DRAW_START = "bottom 90%";
/**
 * When each step lights up on the draw-in timeline: the subs and the heads
 * with their part of the drawing, the rest of the system one after the other
 * while the highs are drawn, the last one as the drawing ends.
 */
const HEADS_INDEX = ASSEMBLY_STEPS.indexOf(ASSEMBLY_STEP.HEADS);
const EXTRA_STEP_GAP = 0.4;
const stepTime = (index: number): number =>
  index <= HEADS_INDEX
    ? index * DRAW_PART_OFFSET
    : (HEADS_INDEX + 1) * DRAW_PART_OFFSET +
      (index - HEADS_INDEX) * EXTRA_STEP_GAP;

/** What comes with the system, as labels around the drawing. */
const CALLOUTS: readonly { step: AssemblyStep; position: string }[] = [
  { step: ASSEMBLY_STEP.AMPLIFICATION, position: "bottomLeft" },
  { step: ASSEMBLY_STEP.MONITORING, position: "topLeft" },
  { step: ASSEMBLY_STEP.CABLING, position: "bottomRight" },
  { step: ASSEMBLY_STEP.ENGINEER, position: "topRight" },
];

const stepNumber = (index: number): string =>
  String(index + 1).padStart(2, "0");

/**
 * "The system, step by step": the drawing of the chosen configuration (4, 6,
 * 12, 12 + KF750 or 20 subs) is drawn in (subs, mids, highs) once it is in
 * view, and the steps light up with it, from the subs to the sound engineer;
 * switching the configuration draws the new one again. With reduced motion
 * the system shows complete. Unconfirmed items of a system carry the "to be
 * confirmed" mark.
 */
const SystemAssembly = () => {
  const { t } = useTranslation();
  const titleId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<SystemSize>(SYSTEM_SIZE.TWELVE);
  // Complete until the draw-in is set up (reduced motion).
  const [step, setStep] = useState(STEP_COUNT);
  const system =
    SOUND_SYSTEMS.find((item) => item.size === size) ?? SOUND_SYSTEMS[0];

  useStackDrawIn(stageRef, {
    start: DRAW_START,
    replayKey: size,
    onTimeline: (timeline: gsap.core.Timeline) => {
      setStep(0);
      ASSEMBLY_STEPS.forEach((_, index) => {
        timeline.call(setStep, [index + 1], stepTime(index));
      });
    },
  });

  return (
    <section className="systemAssembly" aria-labelledby={titleId}>
      <div className="assemblyGrid">
        <div className="assemblyViewer" aria-hidden="true" ref={stageRef}>
          <SpeakerStack
            key={size}
            drawing={STACK_DRAWINGS[size]}
            label={t(`systems.${system.drawingLabelKey}`)}
          />
          {CALLOUTS.map((callout) => (
            <span
              key={callout.step}
              className={`callout ${callout.position} ${
                step > ASSEMBLY_STEPS.indexOf(callout.step) ? "on" : ""
              }`}
            >
              <i />
              {t(`systems.steps.${callout.step}`)}
            </span>
          ))}
        </div>

        <div className="assemblyText">
          <div className="assemblyHead">
            <p className="assemblyEyebrow">{t("rentalPage.assembly.label")}</p>
            <h2 id={titleId} className="assemblyTitle">
              {t("rentalPage.assembly.title")}
            </h2>
            <div
              className="sizeSwitch"
              role="group"
              aria-label={t("rentalPage.assembly.switchLabel")}
            >
              <span className="switchBefore" aria-hidden="true">
                {t("rentalPage.assembly.switchBefore")}
              </span>
              {SOUND_SYSTEMS.map((item) => (
                <button
                  key={item.size}
                  type="button"
                  aria-pressed={item.size === size}
                  aria-label={t(`systems.${item.titleKey}`)}
                  onClick={() => {
                    setSize(item.size);
                  }}
                >
                  {item.headsKey
                    ? t("systems.switchOption", {
                        count: item.subCount,
                        heads: t(`systems.${item.headsKey}`),
                      })
                    : item.subCount}
                </button>
              ))}
              <span aria-hidden="true">
                {t("rentalPage.assembly.switchAfter")}
              </span>
            </div>
          </div>

          <ol className="assemblySteps">
            {ASSEMBLY_STEPS.map((stepKey, index) => (
              <li key={stepKey} className={index < step ? "on" : undefined}>
                <span className="stepNumber" aria-hidden="true">
                  {stepNumber(index)}
                </span>
                <h3 className="stepTitle">{t(`systems.steps.${stepKey}`)}</h3>
                <p className="stepItems">
                  {getStepItems(system, stepKey).map((item) => (
                    <span key={item.labelKey} className="stepItem">
                      {t(`systems.${item.labelKey}`, { ...item.values })}
                      {item.confirmed === false && (
                        <span className="toBeConfirmed">
                          {t("systems.toBeConfirmed")}
                        </span>
                      )}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ol>
          <div className="assemblyProgress" aria-hidden="true">
            <span
              style={{ transform: `scaleX(${String(step / STEP_COUNT)})` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default SystemAssembly;
