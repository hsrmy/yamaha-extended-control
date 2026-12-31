import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems, toPascalCase } from "../libs/common";
import { keyTitle, Render } from "../libs/display";
import { getZoneFeatures, getZoneRange } from "../yxc/client";
import { alertOnError, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type VolumeSetParams = {
  zone: ZoneId;
  /** "db" or "numeric", from the zone's actual_volume_mode_list. */
  mode: string;
  /** The volume as typed in the Property Inspector, e.g. "-30.5". */
  value: string;
};

const modeOf = (settings?: Partial<VolumeSetParams>): string => settings?.mode ?? "db";

/**
 * Sets the volume to `value` in the shown unit, after checking it against
 * the range the device reports for that mode.
 */
const setVolume = async (
  feedback: CommandFeedback,
  zone: ZoneId,
  mode: string,
  text: string | undefined,
): Promise<void> => {
  const value = Number(text);
  const range = await getZoneRange(zone, `actual_volume_${mode}`);

  if (!text || Number.isNaN(value) || !range || value < range.min || value > range.max) {
    throw new Error(`Volume "${text ?? ""}" (${mode}) is not in the range of ${zone}`);
  }

  await sendYxcCommand(feedback, zone, { name: "setActualVolume", params: { mode, value } });
};

const VOLUME_MODE_LABELS: Partial<Record<string, string>> = { db: "dB", numeric: "Numeric" };

/** Sets a zone's volume to a fixed value in the unit the device shows (e.g. dB). */
@action({ UUID: "xyz.emradc.yamaha-extended-control.volume-set" })
export class SetActualVolumeAction extends ZoneAction<VolumeSetParams> {
  protected override render(): Render {
    return (state) => {
      const volume = state.actual_volume;
      return keyTitle("Volume", volume && `${volume.value} ${volume.unit}`.trim());
    };
  }

  protected override datasources() {
    return {
      getVolumeModes: async (settings: Partial<VolumeSetParams>) =>
        toItems(
          (await getZoneFeatures(zoneOf(settings)))?.actual_volume_mode_list ?? [],
          (mode) => VOLUME_MODE_LABELS[mode] ?? toPascalCase(mode),
        ),
    };
  }

  protected override dependentDatasources() {
    return { getVolumeModes: ["zone"] } as const;
  }

  override async onKeyDown(ev: KeyDownEvent<VolumeSetParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const mode = modeOf(ev.payload.settings);

    await alertOnError(ev.action, "volume set failed", () =>
      setVolume(ev.action, zone, mode, ev.payload.settings?.value),
    );
  }
}
