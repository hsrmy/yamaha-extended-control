import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { getPresetNumbers, getTunerPresetBands } from "../yxc/client";
import { Command, sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type PresetSource = "tuner" | "netusb";
type Operation = "recall" | "store";

type PresetParams = {
  zone: ZoneId;
  source: PresetSource;
  operation: Operation;
  /** Tuner only: "common", or the band when presets are kept per band. */
  band: string;
  num: string;
};

const SOURCES: PresetSource[] = ["tuner", "netusb"];
const SOURCE_LABELS: Record<PresetSource, string> = { tuner: "Tuner", netusb: "Net/USB" };
const OPERATIONS: Operation[] = ["recall", "store"];
const OPERATION_LABELS: Record<Operation, string> = {
  recall: "Recall",
  store: "Store current (overwrites)",
};

const sourceOf = (settings?: Partial<PresetParams>): PresetSource =>
  settings?.source ?? "tuner";

/** The command for the key, or undefined if a required setting is missing. */
const commandFor = (zone: ZoneId, settings: Partial<PresetParams>): Command | undefined => {
  const { num, band, operation = "recall" } = settings;
  if (!num) return undefined;

  // Stores what is playing now (the tuner's current station and band).
  if (operation === "store") return { name: "storePreset", params: { num } };

  if (sourceOf(settings) === "netusb") {
    return { name: "recallPreset", params: { zone, num } };
  }
  return band ? { name: "recallPreset", params: { zone, band, num } } : undefined;
};

/**
 * Recalls a tuner or Net/USB preset, or stores what is playing now in one.
 * Per the spec, recalling also switches the zone's input to that source.
 */
@action({ UUID: "xyz.emradc.yamaha-extended-control.preset" })
export class RecallPresetAction extends ZoneAction<PresetParams> {
  protected override datasources() {
    return {
      getPresetSources: () => toItems(SOURCES, (source) => SOURCE_LABELS[source]),
      getPresetOperations: () => toItems(OPERATIONS, (operation) => OPERATION_LABELS[operation]),
      // Bands and preset counts depend on the source chosen on this key.
      getPresetBands: async (settings: Partial<PresetParams>) =>
        sourceOf(settings) === "tuner"
          ? toItems(await getTunerPresetBands(), (band) =>
              band === "common" ? "Common" : band.toUpperCase(),
            )
          : [],
      getPresetNumbers: async (settings: Partial<PresetParams>) =>
        toItems(await getPresetNumbers(sourceOf(settings)), (num) => `Preset ${num}`),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<PresetParams>): Promise<void> {
    const settings = ev.payload.settings ?? {};
    const source = sourceOf(settings);
    const command = commandFor(zoneOf(settings), settings);

    if (!command) {
      ev.action.showAlert();
      return;
    }

    await sendYxcCommand(ev.action, source, command);
  }
}
