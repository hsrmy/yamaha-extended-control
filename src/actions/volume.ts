import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { VolumeAction, ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { IsOn, onOff, Render } from "../libs/display";
import type { ZoneState } from "../yxc/state";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

const VOLUME_ACTIONS: VolumeAction[] = ["up", "down"];
const MUTE_ACTIONS = [true, false];

type VolumeActionParams = {
  zone: ZoneId;
  action: VolumeAction;
};

type MuteActionParams = {
  zone: ZoneId;
  /** The Property Inspector stores the choice as a string. */
  action: "true" | "false";
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.volume" })
export class SetVolumeAction extends ZoneAction<VolumeActionParams> {
  protected override render(): Render {
    return (state) => `Volume\n${state.volume ?? "-"}`;
  }

  protected override datasources() {
    return { getVolumeActions: () => toItems(VOLUME_ACTIONS) };
  }

  override async onKeyDown(ev: KeyDownEvent<VolumeActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const volume = ev.payload.settings?.action ?? "up";

    await sendYxcCommand(ev.action, zone, { name: "setVolume", params: { volume } });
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
    return { getMuteActions: () => toItems(MUTE_ACTIONS) };
  }

  override async onKeyDown(ev: KeyDownEvent<MuteActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const enable = ev.payload.settings?.action ?? "true";

    await sendYxcCommand(ev.action, zone, { name: "setMute", params: { enable } });
  }
}
