import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { PowerAction, ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { IsOn, keyTitle, Render } from "../libs/display";
import type { ZoneState } from "../yxc/state";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

const POWER_ACTIONS: PowerAction[] = ["on", "standby", "toggle"];

type PowerActionParams = {
  zone: ZoneId;
  action: PowerAction;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.power" })
export class SetPowerAction extends ZoneAction<PowerActionParams> {
  protected override render(): Render {
    return (state) => keyTitle("Power", state.power);
  }

  protected override isOn(): IsOn<ZoneState> {
    return (state) => (state.power === undefined ? undefined : state.power === "on");
  }

  protected override datasources() {
    return { getActions: () => toItems(POWER_ACTIONS) };
  }

  override async onKeyDown(ev: KeyDownEvent<PowerActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const power = ev.payload.settings?.action ?? "on";

    await sendYxcCommand(ev.action, zone, { name: "setPower", params: { power } });
  }
}
