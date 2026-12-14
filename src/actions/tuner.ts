import streamDeck, { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, show } from "../libs/display";
import { alertOnError, Command, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshSource } from "../yxc/events";
import type { TunerState } from "../yxc/state";
import { DeviceAction } from "./base";

type CommandDef = {
  label: string;
} & (
  | { command: Command }
  /** setFreq `tuning` value; the band is taken from the tuner's current state. */
  | { tuning: "up" | "down" | "auto_up" | "auto_down" }
);

const setBand = (band: string): Command => ({ name: "setBand", params: { band } });
const switchPreset = (dir: string): Command => ({ name: "switchPreset", params: { dir } });
const setDabService = (dir: string): Command => ({ name: "setDabService", params: { dir } });

const COMMANDS = {
  band_am: { label: "AM", command: setBand("am") },
  band_fm: { label: "FM", command: setBand("fm") },
  band_dab: { label: "DAB", command: setBand("dab") },
  tune_up: { label: "Tune +", tuning: "up" },
  tune_down: { label: "Tune -", tuning: "down" },
  seek_up: { label: "Seek +", tuning: "auto_up" },
  seek_down: { label: "Seek -", tuning: "auto_down" },
  preset_next: { label: "Preset +", command: switchPreset("next") },
  preset_previous: { label: "Preset -", command: switchPreset("previous") },
  dab_service_next: { label: "DAB +", command: setDabService("next") },
  dab_service_previous: { label: "DAB -", command: setDabService("previous") },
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

/** The command to send, or undefined if it cannot be sent in the current band. */
const commandFor = async (def: CommandDef): Promise<Command | undefined> => {
  if ("command" in def) return def.command;

  // Frequency tuning only exists for AM and FM.
  const { band } = await refreshSource("tuner");
  if (band !== "am" && band !== "fm") return undefined;
  return { name: "setFreq", params: { band, tuning: def.tuning } };
};

const run = async (feedback: CommandFeedback, id: CommandId): Promise<void> => {
  const command = await commandFor(COMMANDS[id]);
  if (!command) {
    streamDeck.logger.error("Tuner command not available in this band", { command: id });
    feedback.showAlert();
    return;
  }

  await sendYxcCommand(feedback, "tuner", command);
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
    const id = commandOf(ev.payload.settings);

    await alertOnError(ev.action, "tuner command failed", () => run(ev.action, id));
  }
}
