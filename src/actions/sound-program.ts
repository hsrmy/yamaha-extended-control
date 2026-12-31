import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toNamedItems } from "../libs/common";
import { keyTitle, Render } from "../libs/display";
import { getSoundProgramIds } from "../yxc/client";
import { sendYxcCommand, withParam } from "../yxc/command";
import { getState } from "../yxc/state";
import { currentNames, ZoneAction, zoneOf } from "./base";

type SoundProgramParams = {
  zone: ZoneId;
  program: string;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.sound-program" })
export class SetSoundProgramAction extends ZoneAction<SoundProgramParams> {
  protected override render(): Render {
    return (state) => {
      const program = state.sound_program;
      const name = program && getState("names").sound_program?.[program];
      return keyTitle("Sound", name || program || undefined);
    };
  }

  protected override datasources() {
    return {
      // The list depends on the zone chosen on this key.
      getSoundPrograms: async (settings: Partial<SoundProgramParams>) =>
        toNamedItems(
          await getSoundProgramIds(zoneOf(settings)),
          (await currentNames()).sound_program,
        ),
    };
  }

  protected override dependentDatasources() {
    return { getSoundPrograms: ["zone"] } as const;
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
