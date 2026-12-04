import stack4Subs from "@/assets/svg/systems/stack4Subs.svg?raw";
import stack6Subs from "@/assets/svg/systems/stack6Subs.svg?raw";
import stack12KF from "@/assets/svg/systems/stack12KF.svg?raw";
import stack12Subs from "@/assets/svg/systems/stack12Subs.svg?raw";
import stack20Subs from "@/assets/svg/systems/stack20Subs.svg?raw";

import { SYSTEM_SIZE, type SystemSize } from "./systems";

/**
 * Line drawings of the stacks, as SVG markup for `SpeakerStack` (line art in
 * `currentColor`, speakers in `<g data-part>`).
 */
export const STACK_DRAWINGS: Readonly<Record<SystemSize, string>> = {
  [SYSTEM_SIZE.FOUR]: stack4Subs,
  [SYSTEM_SIZE.SIX]: stack6Subs,
  [SYSTEM_SIZE.TWELVE]: stack12Subs,
  [SYSTEM_SIZE.TWELVE_KF]: stack12KF,
  [SYSTEM_SIZE.TWENTY]: stack20Subs,
};
