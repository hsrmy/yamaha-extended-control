import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneFeatures, ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getZoneFeatures } from "../yxc/client";
import { sendYxcCommand } from "../yxc/command";
import type { ZoneState } from "../yxc/state";
import { ZoneAction, zoneOf } from "./base";

type TargetDef = {
  label: string;
  endpoint: string;
  /** Query parameter name the endpoint expects for the value. */
  param: string;
  /** The values the zone supports, from getFeatures. */
  list: (features: ZoneFeatures) => string[] | undefined;
  /** Values to offer when the zone lists none. */
  fallback: string[];
  /** The current value, from the zone status. */
  read: (state: ZoneState) => string | undefined;
};

/** Zone settings that are one value out of a list the device reports. */
const TARGETS = {
  tone_control: {
    label: "Tone Control",
    endpoint: "setToneControl",
    param: "mode",
    list: (f) => f.tone_control_mode_list,
    // A missing list means the setting is fixed to "manual" (per the spec).
    fallback: ["manual"],
    read: (s) => s.tone_control?.mode,
  },
  equalizer: {
    label: "Equalizer",
    endpoint: "setEqualizer",
    param: "mode",
    list: (f) => f.equalizer_mode_list,
    fallback: ["manual"],
    read: (s) => s.equalizer?.mode,
  },
  audio_select: {
    label: "Audio Select",
    endpoint: "setAudioSelect",
    param: "type",
    // "unavailable" is reported but cannot be set.
    list: (f) => f.audio_select_list?.filter((type) => type !== "unavailable"),
    fallback: [],
    read: (s) => s.audio_select,
  },
  surr_decoder_type: {
    label: "Decoder",
    endpoint: "setSurroundDecoderType",
    param: "type",
    list: (f) => f.surr_decoder_type_list,
    fallback: [],
    read: (s) => s.surr_decoder_type,
  },
} satisfies Record<string, TargetDef>;

type TargetId = keyof typeof TARGETS;

type SoundModeParams = {
  zone: ZoneId;
  target: TargetId;
  /** The value to set (a mode or a type, depending on the target). */
  mode: string;
};

const TARGET_IDS = Object.keys(TARGETS) as TargetId[];

const targetOf = (settings?: Partial<SoundModeParams>): TargetId =>
  settings?.target ?? "tone_control";

/** Values the device supports for `target` in `zone`. */
const getValues = async (zone: ZoneId, target: TargetId): Promise<string[]> => {
  const def: TargetDef = TARGETS[target];
  const features = await getZoneFeatures(zone);
  const list = features ? def.list(features) : undefined;
  return list && list.length > 0 ? list : def.fallback;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-mode" })
export class SoundModeAction extends ZoneAction<SoundModeParams> {
  protected override render(settings: Partial<SoundModeParams>): Render {
    const { label, read }: TargetDef = TARGETS[targetOf(settings)];
    return (state) => `${label}\n${read(state) ?? "-"}`;
  }

  protected override datasources() {
    return {
      getSoundModeTargets: () => toItems(TARGET_IDS, (target) => TARGETS[target].label),
      // The list depends on the zone and target chosen on this key.
      getSoundModes: async (settings: Partial<SoundModeParams>) =>
        toItems(await getValues(zoneOf(settings), targetOf(settings))),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SoundModeParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const { endpoint, param } = TARGETS[targetOf(ev.payload.settings)];
    const value = ev.payload.settings?.mode;

    if (!value) {
      ev.action.showAlert();
      return;
    }

    await sendYxcCommand(ev.action, zone, { name: endpoint, params: { [param]: value } });
  }
}
