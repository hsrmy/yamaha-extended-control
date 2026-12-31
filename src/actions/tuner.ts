import { action, KeyDownEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import type { FrequencyBand, TunerFuncId } from "../types/yxc";
import { frequencyLabel, keyIn, keysOf, toItems } from "../libs/common";
import { Binder, keyTitle, show } from "../libs/display";
import { getTunerFuncIds, getTunerRange } from "../yxc/client";
import { alertOnError, Command, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshSource } from "../yxc/refresh";
import type { TunerState } from "../yxc/state";
import { DeviceAction } from "./base";

type CommandDef = {
  label: string;
  /** The band the command is for; without one, it is for every tuner. */
  band?: TunerFuncId;
} & (
  | { command: Command }
  /** setFreq `tuning` value; the band is taken from the tuner's current state. */
  | { tuning: "up" | "down" | "auto_up" | "auto_down" }
  /** Tunes to the key's frequency setting in this band. */
  | { direct: FrequencyBand }
);

const setBand = (band: string): Command => ({ name: "setBand", params: { band } });
const switchPreset = (dir: string): Command => ({ name: "switchPreset", params: { dir } });
const setDabService = (dir: string): Command => ({ name: "setDabService", params: { dir } });

const COMMANDS = {
  band_am: { label: "AM", band: "am", command: setBand("am") },
  band_fm: { label: "FM", band: "fm", command: setBand("fm") },
  band_dab: { label: "DAB", band: "dab", command: setBand("dab") },
  tune_up: { label: "Tune +", tuning: "up" },
  tune_down: { label: "Tune -", tuning: "down" },
  seek_up: { label: "Seek +", tuning: "auto_up" },
  seek_down: { label: "Seek -", tuning: "auto_down" },
  direct_fm: { label: "FM Direct", band: "fm", direct: "fm" },
  direct_am: { label: "AM Direct", band: "am", direct: "am" },
  preset_next: { label: "Preset +", command: switchPreset("next") },
  preset_previous: { label: "Preset -", command: switchPreset("previous") },
  dab_service_next: { label: "DAB +", band: "dab", command: setDabService("next") },
  dab_service_previous: { label: "DAB -", band: "dab", command: setDabService("previous") },
} satisfies Record<string, CommandDef>;

type CommandId = keyof typeof COMMANDS;

type TunerParams = JsonObject & {
  command: CommandId;
  /** For the Direct commands: MHz for FM (e.g. "82.5"), kHz for AM (e.g. "594"). */
  frequency?: string;
};

const COMMAND_IDS = keysOf(COMMANDS);

/** The commands for the bands the tuner has, or all of them when the device cannot be asked. */
const availableCommands = async (): Promise<CommandId[]> => {
  const funcs = await getTunerFuncIds().catch(() => undefined);
  if (!funcs) return COMMAND_IDS;
  if (funcs.length === 0) return [];
  return COMMAND_IDS.filter((id) => {
    const { band }: CommandDef = COMMANDS[id];
    return !band || funcs.includes(band);
  });
};

/** The key's command; undefined (not set up) when the stored one is not in COMMANDS. */
const commandOf = (settings?: Partial<TunerParams>): CommandId | undefined =>
  keyIn(COMMANDS, settings?.command ?? "preset_next");

/** The frequency setting in kHz, the unit the device uses for both bands; undefined if not a number. */
const directKHz = (band: FrequencyBand, frequency: string | undefined): number | undefined => {
  if (!frequency || !/^\d+(\.\d+)?$/.test(frequency.trim())) return undefined;
  const value = Number(frequency);
  return band === "fm" ? Math.round(value * 1000) : value;
};

/** Throws unless the tuner can tune `band` to `kHz`. */
const checkDirect = async (band: FrequencyBand, kHz: number | undefined): Promise<number> => {
  const range = await getTunerRange(band);
  if (!range) throw new Error(`The tuner has no ${band.toUpperCase()} band`);
  if (
    kHz === undefined ||
    kHz < range.min ||
    kHz > range.max ||
    (range.step > 0 && (kHz - range.min) % range.step !== 0)
  ) {
    const inUnit = (value: number) => (band === "fm" ? `${value / 1000}` : `${value}`);
    const unit = band === "fm" ? "MHz" : "kHz";
    throw new Error(
      `${band.toUpperCase()} frequency must be ${inUnit(range.min)} to ${inUnit(range.max)} ${unit} in ${inUnit(range.step)} ${unit} steps`,
    );
  }
  return kHz;
};

/** The current station, e.g. "FM 87.50", "AM 594", or the DAB service name. */
const station = (state: TunerState): string => {
  switch (state.band) {
    case "fm":
      return state.fm ? frequencyLabel("fm", state.fm.freq) : "FM";
    case "am":
      return state.am ? frequencyLabel("am", state.am.freq) : "AM";
    case "dab":
      return state.dab?.service_label ?? "DAB";
    default:
      return "-";
  }
};

/** The command to send. Throws if it cannot be sent in the current band. */
const commandFor = async (def: CommandDef, frequency?: string): Promise<Command> => {
  if ("command" in def) return def.command;
  if ("direct" in def) {
    const band = def.direct;
    const num = await checkDirect(band, directKHz(band, frequency));
    return { name: "setFreq", params: { band, tuning: "direct", num: String(num) } };
  }

  // Frequency tuning only exists for AM and FM.
  const { band } = await refreshSource("tuner");
  if (band !== "am" && band !== "fm") {
    throw new Error(`Tuning needs the AM or FM band (current: ${band ?? "unknown"})`);
  }
  return { name: "setFreq", params: { band, tuning: def.tuning } };
};

const run = async (feedback: CommandFeedback, id: CommandId, frequency?: string): Promise<void> => {
  await sendYxcCommand(feedback, "tuner", await commandFor(COMMANDS[id], frequency));
};

/** The key's label: the frequency it tunes to for the Direct commands, e.g. "FM 82.50". */
const labelOf = (def: CommandDef, frequency: string | undefined): string => {
  if (!("direct" in def)) return def.label;
  const kHz = directKHz(def.direct, frequency);
  return kHz === undefined ? def.label : frequencyLabel(def.direct, kHz);
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.tuner" })
export class TunerAction extends DeviceAction<TunerParams> {
  protected override display(settings: Partial<TunerParams>): Binder | undefined {
    const id = commandOf(settings);
    if (!id) return undefined;
    const label = labelOf(COMMANDS[id], settings.frequency);
    return show("tuner", (state) => keyTitle(label, station(state)));
  }

  protected override datasources() {
    return {
      getTunerCommands: async () => toItems(await availableCommands(), (id) => COMMANDS[id].label),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<TunerParams>): Promise<void> {
    const id = commandOf(ev.payload.settings);
    if (!id) {
      await ev.action.showAlert();
      return;
    }

    await alertOnError(ev.action, "tuner command failed", () =>
      run(ev.action, id, ev.payload.settings.frequency),
    );
  }
}
