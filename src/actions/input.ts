import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getInputIds } from "../yxc/client";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type InputActionParams = {
  zone: ZoneId;
  input: string;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.input" })
export class SetInputAction extends ZoneAction<InputActionParams> {
  /** Shows the input's display name when known, otherwise its id. */
  protected override render(): Render {
    return (state) => `Input\n${state.input_text ?? state.input ?? "-"}`;
  }

  protected override datasources() {
    return { getInputs: async () => toItems(await getInputIds()) };
  }

  override async onKeyDown(ev: KeyDownEvent<InputActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const input = ev.payload.settings?.input ?? "none";

    await sendYxcCommand(ev.action, zone, { name: "setInput", params: { input } });
  }
}
