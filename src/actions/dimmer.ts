import { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, show } from "../libs/display";
import { getSystemRange, valuesInRange } from "../yxc/client";
import { sendYxcCommand } from "../yxc/command";
import { DeviceAction } from "./base";

type DimmerParams = JsonObject & {
  /** The dimmer value as the Property Inspector stores it; "-1" is auto. */
  value: string;
};

const formatDimmer = (value: number | undefined): string =>
  value === undefined ? "-" : value === -1 ? "Auto" : String(value);

/** Sets the front display / LED brightness. */
@action({ UUID: "xyz.emradc.yamaha-extended-control.dimmer" })
export class SetDimmerAction extends DeviceAction<DimmerParams> {
  protected override display(): Binder {
    return show("system", (state) => `Dimmer\n${formatDimmer(state.dimmer)}`);
  }

  protected override datasources() {
    return {
      // The device reports the range; -1 (auto) is in it only when supported.
      getDimmerValues: async () => {
        const range = await getSystemRange("dimmer");
        return range ? toItems(valuesInRange(range), formatDimmer) : [];
      },
    };
  }

  override async onKeyDown(ev: KeyDownEvent<DimmerParams>): Promise<void> {
    const value = ev.payload.settings?.value;
    if (value === undefined || value === "") {
      ev.action.showAlert();
      return;
    }

    await sendYxcCommand(ev.action, "system", { name: "setDimmer", params: { value } });
  }
}
