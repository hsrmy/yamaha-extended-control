import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { VolumeAction } from "../types/yxc";
import type { MuteActionParams, VolumeActionParams } from "../types/actions";
import { toItems } from "../libs/common";
import { onOff, Render } from "../libs/display";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

const VOLUME_ACTIONS: VolumeAction[] = ["up", "down"];
const MUTE_ACTIONS = [true, false];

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

    await sendYxcCommand(ev.action, "setVolume", zone, `setVolume?volume=${volume}`, {
      action: volume,
    });
  }
}

@action({ UUID: "xyz.emradc.yamaha-extended-control.mute" })
export class SetMuteAction extends ZoneAction<MuteActionParams> {
  protected override render(): Render {
    return (state) => `Mute\n${onOff(state.mute)}`;
  }

  protected override datasources() {
    return { getMuteActions: () => toItems(MUTE_ACTIONS) };
  }

  override async onKeyDown(ev: KeyDownEvent<MuteActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    // The Property Inspector stores "true" / "false" as strings.
    const enable = String(ev.payload.settings?.action ?? true);

    await sendYxcCommand(ev.action, "setMute", zone, `setMute?enable=${enable}`, {
      action: enable,
    });
  }
}
