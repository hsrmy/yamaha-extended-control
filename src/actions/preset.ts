import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { PresetSource, ZoneId } from "../types/yxc";
import { frequencyLabel, keysOf, toItems } from "../libs/common";
import { Binder, keyTitle, show } from "../libs/display";
import { getPresetNumbers, getTunerPresetBands } from "../yxc/client";
import { Command, sendYxcCommand } from "../yxc/command";
import { refreshPresets } from "../yxc/refresh";
import type { PresetState } from "../yxc/state";
import { availableSources, ZoneAction, zoneOf } from "./base";

type Operation = "recall" | "store";

type PresetParams = {
  zone: ZoneId;
  source: PresetSource;
  operation: Operation;
  /** Tuner only: "common", or the band when presets are kept per band. */
  band: string;
  num: string;
};

const SOURCE_LABELS: Record<PresetSource, string> = { tuner: "Tuner", netusb: "Net/USB" };
const OPERATIONS: Operation[] = ["recall", "store"];
const OPERATION_LABELS: Record<Operation, string> = {
  recall: "Recall",
  store: "Store current (overwrites)",
};

const sourceOf = (settings?: Partial<PresetParams>): PresetSource => settings?.source ?? "tuner";

/**
 * The name of preset `num`: the station or item text, or for a tuner preset
 * without text its frequency. `null` when the preset is empty, `undefined`
 * when its list has not been loaded (or a tuner key has no band yet).
 */
export const presetName = (
  presets: PresetState,
  settings: Partial<PresetParams>,
  num: number,
): string | null | undefined => {
  if (sourceOf(settings) === "netusb") {
    const item = presets.netusb?.[num - 1];
    if (!item) return undefined;
    return item.input === "unknown" ? null : item.text || item.input;
  }

  const item = settings.band ? presets.tuner?.[settings.band]?.[num - 1] : undefined;
  if (!item) return undefined;
  if (item.band === "unknown") return null;
  if (item.text) return item.text;
  return item.band === "dab" ? "DAB" : frequencyLabel(item.band, item.number);
};

/** The key title: the preset's name when known, otherwise its number. */
const presetTitle = (presets: PresetState, settings: Partial<PresetParams>): string => {
  const num = Number(settings.num);
  if (settings.operation === "store") return keyTitle("Store", `P${num}`);

  const name = presetName(presets, settings, num);
  return name ? keyTitle(`P${num}`, name) : keyTitle("Preset", num);
};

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
  protected override display(settings: Partial<PresetParams>): Binder | undefined {
    if (!settings.num) return undefined;
    return show("presets", (presets) => presetTitle(presets, settings));
  }

  protected override dependentDatasources() {
    return {
      getPresetBands: ["source"],
      getPresetNumbers: ["source", "band"],
    } as const;
  }

  protected override datasources() {
    return {
      getPresetSources: async () =>
        toItems(await availableSources(keysOf(SOURCE_LABELS)), (source) => SOURCE_LABELS[source]),
      getPresetOperations: () => toItems(OPERATIONS, (operation) => OPERATION_LABELS[operation]),
      // Bands and preset counts depend on the source chosen on this key.
      getPresetBands: async (settings: Partial<PresetParams>) =>
        sourceOf(settings) === "tuner"
          ? toItems(await getTunerPresetBands(), (band) =>
              band === "common" ? "Common" : band.toUpperCase(),
            )
          : [{ label: "Not used for Net/USB", value: "", disabled: true }],
      getPresetNumbers: async (settings: Partial<PresetParams>) => {
        const source = sourceOf(settings);
        // Load the names now, so the list shows what is stored at the moment.
        const presets = await refreshPresets(source).catch(() => ({}));
        return toItems(await getPresetNumbers(source), (num) => {
          const name = presetName(presets, settings, num);
          if (name === undefined) return `Preset ${num}`;
          return `${num}: ${name ?? "(empty)"}`;
        });
      },
    };
  }

  override async onKeyDown(ev: KeyDownEvent<PresetParams>): Promise<void> {
    const settings = ev.payload.settings ?? {};
    await sendYxcCommand(ev.action, sourceOf(settings), commandFor(zoneOf(settings), settings));
  }
}
