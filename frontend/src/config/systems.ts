/**
 * The sound systems shown on the rental page, as typed data. Labels are keys
 * of the `systems` section of the translation files, interpolated with
 * `values`. Every system comes with the same extras (amplification,
 * monitoring, cabling, a sound engineer). An item with `confirmed: false` is
 * not settled yet, so its label carries the "to be confirmed" mark, never
 * shown as fact.
 *
 * `SYSTEM_SIZE` values are the systems' ids (React keys), not labels: two
 * systems share 12 subs, so the KF750 one is `"12kf"`. Show `subCount` (and
 * `headsKey`) to visitors, never the id.
 */
export const SYSTEM_SIZE = {
  FOUR: "4",
  SIX: "6",
  TWELVE: "12",
  TWELVE_KF: "12kf",
  TWENTY: "20",
} as const;
export type SystemSize = (typeof SYSTEM_SIZE)[keyof typeof SYSTEM_SIZE];

/**
 * Part of the speaker stack drawing an item lights up (`data-part`): the
 * subs, the mids (kicks) and the highs (tops).
 */
export const SPEAKER_PART = {
  HIGH: "aigu",
  MID: "mid",
  SUB: "sub",
} as const;
export type SpeakerPart = (typeof SPEAKER_PART)[keyof typeof SPEAKER_PART];

/**
 * Steps of the assembly, in order: the subs go down first, then the heads,
 * then what comes with the system. The value is the key of the step title
 * (`systems.steps.<value>`).
 */
export const ASSEMBLY_STEP = {
  SUBS: "subs",
  HEADS: "heads",
  AMPLIFICATION: "amplification",
  MONITORING: "monitoring",
  CABLING: "cabling",
  ENGINEER: "engineer",
} as const;
export type AssemblyStep = (typeof ASSEMBLY_STEP)[keyof typeof ASSEMBLY_STEP];

export const ASSEMBLY_STEPS: readonly AssemblyStep[] =
  Object.values(ASSEMBLY_STEP);

export interface SystemItem {
  /** Key under `systems` in the translation files. */
  labelKey: string;
  /** Interpolation values of the label (counts). */
  values?: Readonly<Record<string, number>>;
  /** Stack part the item corresponds to, when it is a speaker. */
  part?: SpeakerPart;
  /** Assembly step the item belongs to. */
  step: AssemblyStep;
  /** `false` while the item is not confirmed for this system. */
  confirmed?: boolean;
}

export interface SoundSystem {
  /** Id of the system (see `SYSTEM_SIZE`), never shown as is. */
  size: SystemSize;
  /** Number of subwoofers, the label of the system in the size picker. */
  subCount: number;
  /**
   * Key of the heads' short name, for a system that shares its sub count with
   * another one: the picker shows it after the count ("12 + KF750").
   */
  headsKey?: string;
  /** Key of the system name. */
  titleKey: string;
  /** Key of the drawing's accessible name. */
  drawingLabelKey: string;
  /** Key of the audience the system is sized for, when there is one. */
  capacityKey?: string;
  items: readonly SystemItem[];
}

/** The extras every system comes with. */
const SYSTEM_EXTRAS: readonly SystemItem[] = [
  { labelKey: "items.amplification", step: ASSEMBLY_STEP.AMPLIFICATION },
  { labelKey: "items.monitoring", step: ASSEMBLY_STEP.MONITORING },
  { labelKey: "items.cabling", step: ASSEMBLY_STEP.CABLING },
  { labelKey: "items.engineer", step: ASSEMBLY_STEP.ENGINEER },
];

export const SOUND_SYSTEMS: readonly SoundSystem[] = [
  {
    size: SYSTEM_SIZE.FOUR,
    subCount: 4,
    titleKey: "titles.four",
    drawingLabelKey: "drawings.four",
    capacityKey: "capacities.four",
    items: [
      {
        labelKey: "items.tops",
        values: { count: 2 },
        part: SPEAKER_PART.HIGH,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.kicks",
        values: { count: 2 },
        part: SPEAKER_PART.MID,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.subs",
        values: { count: 4 },
        part: SPEAKER_PART.SUB,
        step: ASSEMBLY_STEP.SUBS,
      },
      ...SYSTEM_EXTRAS,
    ],
  },
  {
    size: SYSTEM_SIZE.SIX,
    subCount: 6,
    titleKey: "titles.six",
    drawingLabelKey: "drawings.six",
    capacityKey: "capacities.six",
    items: [
      {
        labelKey: "items.jmodOnTop",
        values: { count: 2 },
        part: SPEAKER_PART.HIGH,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.subsLying",
        values: { count: 6, perSide: 3 },
        part: SPEAKER_PART.SUB,
        step: ASSEMBLY_STEP.SUBS,
      },
      ...SYSTEM_EXTRAS,
    ],
  },
  {
    size: SYSTEM_SIZE.TWELVE,
    subCount: 12,
    titleKey: "titles.twelve",
    drawingLabelKey: "drawings.twelve",
    capacityKey: "capacities.twelve",
    items: [
      {
        labelKey: "items.tops",
        values: { count: 6 },
        part: SPEAKER_PART.HIGH,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.kicks",
        values: { count: 6 },
        part: SPEAKER_PART.MID,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.subs",
        values: { count: 12 },
        part: SPEAKER_PART.SUB,
        step: ASSEMBLY_STEP.SUBS,
      },
      ...SYSTEM_EXTRAS,
    ],
  },
  {
    // The 12 subs with two clusters of 3 EAW KF750 standing on them
    // (ground-stacked). It comes with the same extras as the other systems.
    size: SYSTEM_SIZE.TWELVE_KF,
    subCount: 12,
    headsKey: "heads.kf",
    titleKey: "titles.twelveKf",
    drawingLabelKey: "drawings.twelveKf",
    items: [
      {
        labelKey: "items.kf",
        values: { count: 6, perSide: 3 },
        part: SPEAKER_PART.HIGH,
        step: ASSEMBLY_STEP.HEADS,
        confirmed: true,
      },
      {
        labelKey: "items.subs",
        values: { count: 12 },
        part: SPEAKER_PART.SUB,
        step: ASSEMBLY_STEP.SUBS,
        confirmed: true,
      },
      ...SYSTEM_EXTRAS,
    ],
  },
  {
    // The XXL system: 20 subs lying in two rows, two clusters of 3 EAW KF750.
    size: SYSTEM_SIZE.TWENTY,
    subCount: 20,
    titleKey: "titles.twenty",
    drawingLabelKey: "drawings.twenty",
    capacityKey: "capacities.twenty",
    items: [
      {
        labelKey: "items.kf",
        values: { count: 6, perSide: 3 },
        part: SPEAKER_PART.HIGH,
        step: ASSEMBLY_STEP.HEADS,
      },
      {
        labelKey: "items.subs",
        values: { count: 20 },
        part: SPEAKER_PART.SUB,
        step: ASSEMBLY_STEP.SUBS,
      },
      ...SYSTEM_EXTRAS,
    ],
  },
];

/** The items of a system that belong to an assembly step, in list order. */
export const getStepItems = (
  system: SoundSystem,
  step: AssemblyStep,
): SystemItem[] => system.items.filter((item) => item.step === step);
