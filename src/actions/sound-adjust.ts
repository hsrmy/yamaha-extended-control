import streamDeck, { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getZoneFeatures } from "../yxc/client";
import { CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/events";
import type { ZoneState } from "../yxc/state";
import { ZoneAction, zoneOf } from "./base";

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

const PARAMETER_IDS = Object.keys(PARAMETERS) as ParameterId[];
const DIRECTIONS: Direction[] = ["up", "down"];

const parameterOf = (settings?: Partial<SoundAdjustParams>): ParameterId =>
  settings?.parameter ?? "balance";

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
  const range = (await getZoneFeatures(zone))?.range_step.find((r) => r.id === def.range);

  if (current === undefined || !range) {
    streamDeck.logger.error("Sound value unavailable", { zone, parameter });
    feedback.showAlert();
    return;
  }

  const delta = direction === "up" ? range.step : -range.step;
  const value = Math.min(range.max, Math.max(range.min, current + delta));

  await sendYxcCommand(feedback, def.endpoint, zone, `${def.endpoint}?${def.param}=${value}`, {
    parameter,
    value,
  });
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-adjust" })
export class SoundAdjustAction extends ZoneAction<SoundAdjustParams> {
  protected override render(settings: Partial<SoundAdjustParams>): Render {
    const { label, read } = PARAMETERS[parameterOf(settings)];
    return (state) => `${label}\n${read(state) ?? "-"}`;
  }

  protected override datasources() {
    return {
      getSoundParameters: () => toItems(PARAMETER_IDS, (id) => PARAMETERS[id].label),
      getAdjustDirections: () => toItems(DIRECTIONS),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SoundAdjustParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const parameter = parameterOf(ev.payload.settings);
    const direction = ev.payload.settings?.direction ?? "up";

    try {
      await adjust(ev.action, zone, parameter, direction);
    } catch (error) {
      ev.action.showAlert();
      streamDeck.logger.error("sound adjust failed", error);
    }
  }
}
