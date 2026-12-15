import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toNamedItems } from "../libs/common";
import { keyTitle, Render } from "../libs/display";
import { getInputIds } from "../yxc/client";
import { CommandParams, sendYxcCommand } from "../yxc/command";
import { currentNames, ZoneAction, zoneOf } from "./base";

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
    return (state) => keyTitle("Input", state.input_text ?? state.input);
  }

  protected override datasources() {
    return {
      // Labelled with the names set on the device, e.g. "BD Player".
      getInputs: async () => toNamedItems(await getInputIds(), (await currentNames()).input),
    };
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
