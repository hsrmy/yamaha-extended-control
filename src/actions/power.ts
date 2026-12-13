import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { PowerAction } from "../types/yxc";
import type { PowerActionParams } from "../types/actions";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

const POWER_ACTIONS: PowerAction[] = ["on", "standby", "toggle"];

@action({ UUID: "xyz.emradc.yamaha-extended-control.power" })
export class SetPowerAction extends ZoneAction<PowerActionParams> {
  protected override render(): Render {
    return (state) => `Power\n${state.power ?? "-"}`;
  }

  protected override datasources() {
    return { getActions: () => toItems(POWER_ACTIONS) };
  }

  override async onKeyDown(ev: KeyDownEvent<PowerActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const power = ev.payload.settings?.action ?? "on";

    await sendYxcCommand(ev.action, "setPower", zone, `setPower?power=${power}`, {
      action: power,
    });
  }
}
