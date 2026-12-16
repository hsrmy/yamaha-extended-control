import { action, DidReceiveSettingsEvent, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneFeatures, ZoneId } from "../types/yxc";
import { keyIn, keysOf, toItems } from "../libs/common";
import { keyTitle, Render } from "../libs/display";
import { getZoneFeatures } from "../yxc/client";
import { sendYxcCommand, withParam } from "../yxc/command";
import type { ZoneState } from "../yxc/state";
import { supportedOnly, ZoneAction, zoneOf } from "./base";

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
  // MusicCast Link: how the zone trades delay against a stable connection.
  link_control: {
    label: "Link Control",
    endpoint: "setLinkControl",
    param: "control",
    list: (f) => f.link_control_list,
    fallback: [],
    read: (s) => s.link_control,
  },
  // MusicCast Link: whether audio is delayed to match the picture.
  link_audio_delay: {
    label: "Audio Delay",
    endpoint: "setLinkAudioDelay",
    param: "delay",
    list: (f) => f.link_audio_delay_list,
    fallback: [],
    read: (s) => s.link_audio_delay,
  },
} satisfies Record<string, TargetDef>;

type TargetId = keyof typeof TARGETS;

type SoundModeParams = {
  zone: ZoneId;
  target: TargetId;
  /** The value to set (a mode or a type, depending on the target). */
  mode: string;
};

const TARGET_IDS = keysOf(TARGETS);

/** The key's target; undefined (not set up) when the stored one is not in TARGETS. */
const targetOf = (settings?: Partial<SoundModeParams>): TargetId | undefined =>
  keyIn(TARGETS, settings?.target ?? "tone_control");

const valuesFrom = (features: ZoneFeatures | undefined, target: TargetId | undefined): string[] => {
  if (!target) return [];
  const def: TargetDef = TARGETS[target];
  const list = features ? def.list(features) : undefined;
  return list && list.length > 0 ? list : def.fallback;
};

/** Values the device supports for `target` in `zone`. */
const getValues = async (zone: ZoneId, target: TargetId | undefined): Promise<string[]> =>
  target ? valuesFrom(await getZoneFeatures(zone), target) : [];

/**
 * Whether `mode` is a value of the key's target. A value chosen for another
 * target stays in the settings when the target is changed (e.g. "manual"
 * from Tone Control), and the device rejects it. True when the device
 * cannot be asked, so the key still tries; false when the target is unknown.
 */
const isValueOfTarget = async (
  settings: Partial<SoundModeParams>,
  mode: string,
): Promise<boolean> => {
  if (!targetOf(settings)) return false;
  const features = await getZoneFeatures(zoneOf(settings)).catch(() => undefined);
  return !features || valuesFrom(features, targetOf(settings)).includes(mode);
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-mode" })
export class SoundModeAction extends ZoneAction<SoundModeParams> {
  protected override render(settings: Partial<SoundModeParams>): Render | undefined {
    const target = targetOf(settings);
    if (!target) return undefined;
    const { label, read }: TargetDef = TARGETS[target];
    return (state) => keyTitle(label, read(state));
  }

  protected override datasources() {
    return {
      getSoundModeTargets: async (settings: Partial<SoundModeParams>) =>
        toItems(
          await supportedOnly(zoneOf(settings), TARGET_IDS),
          (target) => TARGETS[target].label,
        ),
      // The list depends on the zone and target chosen on this key.
      getSoundModes: async (settings: Partial<SoundModeParams>) =>
        toItems(await getValues(zoneOf(settings), targetOf(settings))),
    };
  }

  protected override dependentDatasources() {
    return {
      getSoundModeTargets: ["zone"],
      getSoundModes: ["zone", "target"],
    } as const;
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SoundModeParams>): Promise<void> {
    await super.onDidReceiveSettings(ev);

    // Clear a value left over from the previous target, so the dropdown asks again.
    const { mode, ...rest } = ev.payload.settings;
    if (mode && !(await isValueOfTarget(ev.payload.settings, mode))) {
      await ev.action.setSettings(rest as SoundModeParams);
    }
  }

  override async onKeyDown(ev: KeyDownEvent<SoundModeParams>): Promise<void> {
    const { settings } = ev.payload;
    const target = targetOf(settings);
    const mode = settings?.mode;
    const command =
      target && mode && (await isValueOfTarget(settings, mode))
        ? withParam(TARGETS[target].endpoint, TARGETS[target].param, mode)
        : undefined;

    await sendYxcCommand(ev.action, zoneOf(settings), command);
  }
}
