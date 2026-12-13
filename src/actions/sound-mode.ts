import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getZoneFeatures } from "../yxc/client";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

/** The two sound settings that have a mode. */
const TARGETS = {
  tone_control: { label: "Tone Control", endpoint: "setToneControl" },
  equalizer: { label: "Equalizer", endpoint: "setEqualizer" },
} as const;

type TargetId = keyof typeof TARGETS;

type SoundModeParams = {
  zone: ZoneId;
  target: TargetId;
  mode: string;
};

const TARGET_IDS = Object.keys(TARGETS) as TargetId[];

const targetOf = (settings?: Partial<SoundModeParams>): TargetId =>
  settings?.target ?? "tone_control";

/**
 * Modes the device supports for `target` in `zone`.
 * A missing list means the setting is fixed to "manual" (per the spec).
 */
const getModes = async (zone: ZoneId, target: TargetId): Promise<string[]> => {
  const features = await getZoneFeatures(zone);
  const list =
    target === "tone_control"
      ? features?.tone_control_mode_list
      : features?.equalizer_mode_list;
  return list && list.length > 0 ? list : ["manual"];
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-mode" })
export class SoundModeAction extends ZoneAction<SoundModeParams> {
  protected override render(settings: Partial<SoundModeParams>): Render {
    const target = targetOf(settings);
    return (state) => {
      const mode = target === "tone_control" ? state.tone_control?.mode : state.equalizer?.mode;
      return `${TARGETS[target].label}\n${mode ?? "-"}`;
    };
  }

  protected override datasources() {
    return {
      getSoundModeTargets: () => toItems(TARGET_IDS, (target) => TARGETS[target].label),
      // The mode list depends on the zone and target chosen on this key.
      getSoundModes: async (settings: Partial<SoundModeParams>) =>
        toItems(await getModes(zoneOf(settings), targetOf(settings))),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SoundModeParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const target = targetOf(ev.payload.settings);
    const mode = ev.payload.settings?.mode;

    if (!mode) {
      ev.action.showAlert();
      return;
    }

    const { endpoint } = TARGETS[target];
    await sendYxcCommand(ev.action, endpoint, zone, `${endpoint}?mode=${encodeURIComponent(mode)}`, {
      target,
      mode,
    });
  }
}
