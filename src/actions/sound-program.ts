import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { getSoundProgramIds } from "../yxc/client";
import { sendYxcCommand, withParam } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type SoundProgramParams = {
  zone: ZoneId;
  program: string;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-program" })
export class SetSoundProgramAction extends ZoneAction<SoundProgramParams> {
  protected override render(): Render {
    return (state) => `Sound\n${state.sound_program ?? "-"}`;
  }

  protected override datasources() {
    return {
      // The list depends on the zone chosen on this key.
      getSoundPrograms: async (settings: Partial<SoundProgramParams>) =>
        toItems(await getSoundProgramIds(zoneOf(settings))),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SoundProgramParams>): Promise<void> {
    const { program } = ev.payload.settings ?? {};
    await sendYxcCommand(
      ev.action,
      zoneOf(ev.payload.settings),
      withParam("setSoundProgram", "program", program),
    );
  }
}
