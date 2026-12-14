import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { VolumeAction, ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { IsOn, onOff, Render } from "../libs/display";
import { getVolumeSteps } from "../yxc/client";
import { alertOnError, sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/events";
import type { ZoneState } from "../yxc/state";
import { ZoneAction, zoneOf } from "./base";
import { switchCommand } from "./switch";

const VOLUME_ACTIONS: VolumeAction[] = ["up", "down"];
const MUTE_ACTIONS = ["true", "false", "toggle"] as const;

type MuteMode = (typeof MUTE_ACTIONS)[number];

type VolumeActionParams = {
  zone: ZoneId;
  action: VolumeAction;
  /** How far one press moves the volume. Unset: the device's smallest step. */
  step?: string;
};

type MuteActionParams = {
  zone: ZoneId;
  /** The Property Inspector stores the choice as a string. */
  action: MuteMode;
};

const MUTE_LABELS: Record<MuteMode, string> = { true: "Mute", false: "Unmute", toggle: "Toggle" };

@action({ UUID: "xyz.emradc.yamaha-extended-control.volume" })
export class SetVolumeAction extends ZoneAction<VolumeActionParams> {
  protected override render(): Render {
    return (state) => `Volume\n${state.volume ?? "-"}`;
  }

  protected override datasources() {
    return {
      getVolumeActions: () => toItems(VOLUME_ACTIONS),
      // The steps depend on the zone chosen on this key.
      getVolumeSteps: async (settings: Partial<VolumeActionParams>) =>
        toItems(await getVolumeSteps(zoneOf(settings)), String),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<VolumeActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const volume = ev.payload.settings?.action ?? "up";
    const step = ev.payload.settings?.step;

    await sendYxcCommand(ev.action, zone, {
      name: "setVolume",
      params: step ? { volume, step } : { volume },
    });
  }
}

@action({ UUID: "xyz.emradc.yamaha-extended-control.mute" })
export class SetMuteAction extends ZoneAction<MuteActionParams> {
  protected override render(): Render {
    return (state) => `Mute\n${onOff(state.mute)}`;
  }

  /** The "on" image means muted. */
  protected override isOn(): IsOn<ZoneState> {
    return (state) => state.mute;
  }

  protected override datasources() {
    return { getMuteActions: () => toItems(MUTE_ACTIONS, (mode) => MUTE_LABELS[mode]) };
  }

  override async onKeyDown(ev: KeyDownEvent<MuteActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const action = ev.payload.settings?.action ?? "true";
    const mode = action === "toggle" ? "toggle" : action === "true" ? "on" : "off";

    await alertOnError(ev.action, "mute failed", async () => {
      const readCurrent = async () => (await refreshZone(zone)).mute;
      await sendYxcCommand(ev.action, zone, await switchCommand("setMute", mode, readCurrent));
    });
  }
}
