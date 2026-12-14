import streamDeck, { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, onOff, show } from "../libs/display";
import { getSystemFuncIds } from "../yxc/client";
import { alertOnError, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshSystem } from "../yxc/events";
import { DeviceAction } from "./base";
import { SWITCH_MODES, SwitchMode, switchTarget } from "./switch";

/**
 * Device-wide on/off settings. Each id is both the system `func_list` entry
 * that says the device has it and the getFuncStatus field with its value.
 */
const SETTINGS = {
  speaker_a: { label: "Speaker A", endpoint: "setSpeakerA" },
  speaker_b: { label: "Speaker B", endpoint: "setSpeakerB" },
  hdmi_out_1: { label: "HDMI OUT 1", endpoint: "setHdmiOut1" },
  hdmi_out_2: { label: "HDMI OUT 2", endpoint: "setHdmiOut2" },
  hdmi_out_3: { label: "HDMI OUT 3", endpoint: "setHdmiOut3" },
  party_mode: { label: "Party Mode", endpoint: "setPartyMode" },
  zone_b_volume_sync: { label: "Zone B Sync", endpoint: "setZoneBVolumeSync" },
  auto_power_standby: { label: "Auto Standby", endpoint: "setAutoPowerStandby" },
  auto_play: { label: "Auto Play", endpoint: "setAutoPlay" },
  ir_sensor: { label: "IR Sensor", endpoint: "setIrSensor" },
} as const;

type SettingId = keyof typeof SETTINGS;

type SystemSettingParams = JsonObject & {
  setting: SettingId;
  mode: SwitchMode;
};

const SETTING_IDS = Object.keys(SETTINGS) as SettingId[];

const settingOf = (settings?: Partial<SystemSettingParams>): SettingId =>
  settings?.setting ?? "speaker_a";

const apply = async (
  feedback: CommandFeedback,
  setting: SettingId,
  mode: SwitchMode,
): Promise<void> => {
  const enable = await switchTarget(mode, async () => (await refreshSystem())[setting]);
  if (enable === undefined) {
    streamDeck.logger.error("System setting state unavailable", { setting });
    feedback.showAlert();
    return;
  }

  await sendYxcCommand(feedback, "system", {
    name: SETTINGS[setting].endpoint,
    params: { enable },
  });
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.system-setting" })
export class SystemSettingAction extends DeviceAction<SystemSettingParams> {
  protected override display(settings: Partial<SystemSettingParams>): Binder {
    const setting = settingOf(settings);
    return show(
      "system",
      (state) => `${SETTINGS[setting].label}\n${onOff(state[setting])}`,
      (state) => state[setting],
    );
  }

  protected override datasources() {
    return {
      // Only the settings this device has.
      getSystemSettings: async () => {
        const funcs: readonly string[] = await getSystemFuncIds();
        const ids = SETTING_IDS.filter((id) => funcs.includes(id));
        return toItems(ids, (id) => SETTINGS[id].label);
      },
      getSystemSettingModes: () => toItems(SWITCH_MODES),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SystemSettingParams>): Promise<void> {
    const setting = settingOf(ev.payload.settings);
    const mode = ev.payload.settings?.mode ?? "toggle";

    await alertOnError(ev.action, "system setting failed", () =>
      apply(ev.action, setting, mode),
    );
  }
}
