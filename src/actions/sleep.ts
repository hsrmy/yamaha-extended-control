import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import type { Render } from "../libs/display";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

/** Sleep timer values accepted by setSleep, in minutes. 0 turns the timer off. */
const SLEEP_MINUTES = [0, 30, 60, 90, 120] as const;

type SleepParams = {
  zone: ZoneId;
  sleep: string;
};

const formatMinutes = (minutes: number | undefined): string =>
  !minutes ? "Off" : `${minutes} min`;

@action({ UUID: "xyz.emradc.yamaha-extended-control.sleep" })
export class SetSleepAction extends ZoneAction<SleepParams> {
  protected override render(): Render {
    return (state) => `Sleep\n${formatMinutes(state.sleep)}`;
  }

  protected override datasources() {
    return { getSleepValues: () => toItems(SLEEP_MINUTES, formatMinutes) };
  }

  override async onKeyDown(ev: KeyDownEvent<SleepParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const sleep = ev.payload.settings?.sleep ?? "0";

    await sendYxcCommand(ev.action, "setSleep", zone, `setSleep?sleep=${sleep}`, {
      sleep,
    });
  }
}
