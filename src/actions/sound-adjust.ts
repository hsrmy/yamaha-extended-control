import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { keyIn, keysOf, toItems } from "../libs/common";
import { keyTitle, Render } from "../libs/display";
import { getZoneRange } from "../yxc/client";
import { alertOnError, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/refresh";
import type { ZoneState } from "../yxc/state";
import { supportedOnly, ZoneAction, zoneOf } from "./base";

type ParameterDef = {
  label: string;
  /** `id` of the entry in `range_step` from getFeatures that gives min / max / step. */
  range: string;
  endpoint: string;
  /** Query parameter name the endpoint expects for the value. */
  param: string;
  read: (state: ZoneState) => number | undefined;
};

/** Zone sound values that can be raised or lowered one step at a time. */
const PARAMETERS = {
  balance: {
    label: "Balance",
    range: "balance",
    endpoint: "setBalance",
    param: "value",
    read: (s) => s.balance,
  },
  dialogue_level: {
    label: "Dialogue Lvl",
    range: "dialogue_level",
    endpoint: "setDialogueLevel",
    param: "value",
    read: (s) => s.dialogue_level,
  },
  dialogue_lift: {
    label: "Dialogue Lift",
    range: "dialogue_lift",
    endpoint: "setDialogueLift",
    param: "value",
    read: (s) => s.dialogue_lift,
  },
  subwoofer_volume: {
    label: "Subwoofer",
    range: "subwoofer_volume",
    endpoint: "setSubwooferVolume",
    param: "volume",
    read: (s) => s.subwoofer_volume,
  },
  bass: {
    label: "Bass",
    range: "tone_control",
    endpoint: "setToneControl",
    param: "bass",
    read: (s) => s.tone_control?.bass,
  },
  treble: {
    label: "Treble",
    range: "tone_control",
    endpoint: "setToneControl",
    param: "treble",
    read: (s) => s.tone_control?.treble,
  },
  low: {
    label: "Low",
    range: "equalizer",
    endpoint: "setEqualizer",
    param: "low",
    read: (s) => s.equalizer?.low,
  },
  mid: {
    label: "Mid",
    range: "equalizer",
    endpoint: "setEqualizer",
    param: "mid",
    read: (s) => s.equalizer?.mid,
  },
  high: {
    label: "High",
    range: "equalizer",
    endpoint: "setEqualizer",
    param: "high",
    read: (s) => s.equalizer?.high,
  },
} satisfies Record<string, ParameterDef>;

type ParameterId = keyof typeof PARAMETERS;
type Direction = "up" | "down";

type SoundAdjustParams = {
  zone: ZoneId;
  parameter: ParameterId;
  direction: Direction;
};

const PARAMETER_IDS = keysOf(PARAMETERS);
const DIRECTIONS: Direction[] = ["up", "down"];

/** The key's parameter; undefined (not set up) when the stored one is not in PARAMETERS. */
const parameterOf = (settings?: Partial<SoundAdjustParams>): ParameterId | undefined =>
  keyIn(PARAMETERS, settings?.parameter ?? "balance");

/**
 * Moves the value one step up or down within the device's range.
 * The current value is read from the device first, so repeated presses stay accurate.
 */
const adjust = async (
  feedback: CommandFeedback,
  zone: ZoneId,
  parameter: ParameterId,
  direction: Direction,
): Promise<void> => {
  const def = PARAMETERS[parameter];

  const current = def.read(await refreshZone(zone));
  const range = await getZoneRange(zone, def.range);

  if (current === undefined || !range) {
    throw new Error(`${parameter}: ${zone} does not report its value or range`);
  }

  const delta = direction === "up" ? range.step : -range.step;
  const value = Math.min(range.max, Math.max(range.min, current + delta));

  await sendYxcCommand(feedback, zone, { name: def.endpoint, params: { [def.param]: value } });
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-adjust" })
export class SoundAdjustAction extends ZoneAction<SoundAdjustParams> {
  protected override render(settings: Partial<SoundAdjustParams>): Render | undefined {
    const parameter = parameterOf(settings);
    if (!parameter) return undefined;
    const { label, read } = PARAMETERS[parameter];
    return (state) => keyTitle(label, read(state));
  }

  protected override datasources() {
    return {
      // A value can only be stepped when the device reports its range.
      getSoundParameters: async (settings: Partial<SoundAdjustParams>) =>
        toItems(
          await supportedOnly(zoneOf(settings), PARAMETER_IDS, (features, id) =>
            features.range_step.some((range) => range.id === PARAMETERS[id].range),
          ),
          (id) => PARAMETERS[id].label,
        ),
      getAdjustDirections: () => toItems(DIRECTIONS),
    };
  }

  protected override dependentDatasources() {
    return { getSoundParameters: ["zone"] } as const;
  }

  override async onKeyDown(ev: KeyDownEvent<SoundAdjustParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const parameter = parameterOf(ev.payload.settings);
    if (!parameter) {
      await ev.action.showAlert();
      return;
    }
    const direction = ev.payload.settings?.direction ?? "up";

    await alertOnError(ev.action, "sound adjust failed", () =>
      adjust(ev.action, zone, parameter, direction),
    );
  }
}
