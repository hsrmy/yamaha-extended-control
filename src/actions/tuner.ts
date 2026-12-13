import streamDeck, { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, show } from "../libs/display";
import { sendYxcCommand } from "../yxc/command";
import { refreshSource } from "../yxc/events";
import type { TunerState } from "../yxc/state";
import { DeviceAction } from "./base";

type CommandDef = {
  label: string;
} & (
  | { query: string }
  /** setFreq `tuning` value; the band is taken from the tuner's current state. */
  | { tuning: "up" | "down" | "auto_up" | "auto_down" }
);

const COMMANDS = {
  band_am: { label: "AM", query: "setBand?band=am" },
  band_fm: { label: "FM", query: "setBand?band=fm" },
  band_dab: { label: "DAB", query: "setBand?band=dab" },
  tune_up: { label: "Tune +", tuning: "up" },
  tune_down: { label: "Tune -", tuning: "down" },
  seek_up: { label: "Seek +", tuning: "auto_up" },
  seek_down: { label: "Seek -", tuning: "auto_down" },
  preset_next: { label: "Preset +", query: "switchPreset?dir=next" },
  preset_previous: { label: "Preset -", query: "switchPreset?dir=previous" },
} satisfies Record<string, CommandDef>;

type CommandId = keyof typeof COMMANDS;

type TunerParams = JsonObject & {
  command: CommandId;
};

const COMMAND_IDS = Object.keys(COMMANDS) as CommandId[];

const commandOf = (settings?: Partial<TunerParams>): CommandId =>
  settings?.command ?? "preset_next";

/** The current station, e.g. "FM 87.50", "AM 594", or the DAB service name. */
const station = (state: TunerState): string => {
  switch (state.band) {
    case "fm":
      return state.fm ? `FM ${(state.fm.freq / 1000).toFixed(2)}` : "FM";
    case "am":
      return state.am ? `AM ${state.am.freq}` : "AM";
    case "dab":
      return state.dab?.service_label ?? "DAB";
    default:
      return "-";
  }
};

/** The query for a command, or undefined if it cannot be sent in the current band. */
const queryFor = async (def: CommandDef): Promise<string | undefined> => {
  if ("query" in def) return def.query;

  // Frequency tuning only exists for AM and FM.
  const { band } = await refreshSource("tuner");
  if (band !== "am" && band !== "fm") return undefined;
  return `setFreq?band=${band}&tuning=${def.tuning}`;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.tuner" })
export class TunerAction extends DeviceAction<TunerParams> {
  protected override display(settings: Partial<TunerParams>): Binder {
    const { label } = COMMANDS[commandOf(settings)];
    return show("tuner", (state) => `${label}\n${station(state)}`);
  }

  protected override datasources() {
    return {
      getTunerCommands: () => toItems(COMMAND_IDS, (id) => COMMANDS[id].label),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<TunerParams>): Promise<void> {
    const command = commandOf(ev.payload.settings);

    try {
      const query = await queryFor(COMMANDS[command]);
      if (!query) {
        streamDeck.logger.error("Tuner command not available in this band", { command });
        ev.action.showAlert();
        return;
      }

      await sendYxcCommand(ev.action, query.split("?")[0], "tuner", query, { command });
    } catch (error) {
      ev.action.showAlert();
      streamDeck.logger.error("tuner command failed", error);
    }
  }
}
