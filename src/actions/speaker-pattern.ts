import { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, keyTitle, show } from "../libs/display";
import { getSpeakerPatternNumbers } from "../yxc/client";
import { sendYxcCommand, withParam } from "../yxc/command";
import { DeviceAction } from "./base";

type SpeakerPatternParams = JsonObject & {
  num: string;
};

/** Switches to one of the speaker setting patterns stored on the device. */
@action({ UUID: "xyz.emradc.yamaha-extended-control.speaker-pattern" })
export class SetSpeakerPatternAction extends DeviceAction<SpeakerPatternParams> {
  protected override display(): Binder {
    return show("system", (state) => keyTitle("Speakers", state.speaker_pattern));
  }

  protected override datasources() {
    return {
      getSpeakerPatterns: async () =>
        toItems(await getSpeakerPatternNumbers(), (num) => `Pattern ${num}`),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SpeakerPatternParams>): Promise<void> {
    const { num } = ev.payload.settings ?? {};
    await sendYxcCommand(ev.action, "system", withParam("setSpeakerPattern", "num", num));
  }
}
