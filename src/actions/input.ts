import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getInputIds } from "../yxc/client";
import { CommandParams, sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type InputActionParams = {
  zone: ZoneId;
  input: string;
  /** Do not start playing when switching to a Net/USB input (API 1.12 or later). */
  disableAutoPlay?: boolean;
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
    const params: CommandParams = ev.payload.settings?.disableAutoPlay
      ? { input, mode: "autoplay_disabled" }
      : { input };

    await sendYxcCommand(ev.action, zone, { name: "setInput", params });
  }
}
