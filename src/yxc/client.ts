import streamDeck from "@elgato/streamdeck";

import type { GlobalSettings } from "../types/settings";
import type {
  FrequencyBand,
  GetFeaturesResponse,
  GetSoundProgramListResponse,
  PresetSource,
  RangeStep,
  SourceId,
  SystemFuncId,
  TunerFuncId,
  ZoneFeatures,
  ZoneId,
} from "../types/yxc";

/** UDP port on which this plugin receives YXC event notifications. */
export const EVENT_PORT = 41100;

// Every request carries these headers. The device only sends event
// notifications to applications that identify themselves this way, and it
// forgets the subscription after 10 minutes without a request.
const APP_HEADERS = {
  "X-AppName": "MusicCast/1.0(StreamDeck)",
  "X-AppPort": String(EVENT_PORT),
};

/**
 * How long to wait for an answer. The device is on the local network, so one
 * that takes longer is not responding; without a limit, every caller sharing
 * a getFeatures request would wait with it.
 */
const TIMEOUT_MS = 5000;

/** The port used until another one is entered. */
export const DEFAULT_PORT = "80";

const getEndpoint = async (): Promise<string> => {
  const settings = await streamDeck.settings.getGlobalSettings<GlobalSettings>();
  const { ipAddress } = settings;
  const port = settings.port || DEFAULT_PORT;
  const host = port === DEFAULT_PORT ? ipAddress : `${ipAddress}:${port}`;
  return `http://${host}/YamahaExtendedControl`;
};

const getFrom = async <T>(endpoint: string, path: string): Promise<T> => {
  const res = await fetch(`${endpoint}${path}`, {
    headers: APP_HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return (await res.json()) as T;
};

/**
 * GETs a YXC path such as `/v1/main/getStatus` and returns the parsed body.
 * The caller checks `response_code`. Throws when the device does not answer in
 * time.
 */
export const yxcGet = async <T>(path: string): Promise<T> => getFrom(await getEndpoint(), path);

/** 1, 2, … `count`; empty when `count` is 0. */
const numbersUpTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

const fetchFeatures = async (endpoint: string): Promise<GetFeaturesResponse> => {
  try {
    const data = await getFrom<GetFeaturesResponse>(endpoint, "/v1/system/getFeatures");

    if (data.response_code !== 0) {
      throw new Error(`getFeatures failed with response_code ${data.response_code}`);
    }

    return data;
  } catch (error) {
    streamDeck.logger.error("Error fetching YXC features:", error);
    throw error;
  }
};

/** The getFeatures requests that have not been answered yet, by endpoint. */
const pendingFeatures = new Map<string, Promise<GetFeaturesResponse>>();

/**
 * Loads the device's features. Callers that ask at the same time share one
 * request. The answer is not kept, so a later call sees changes, and requests
 * are shared per endpoint, so a new device address never gets the old
 * device's features.
 */
const getFeatures = async (): Promise<GetFeaturesResponse> => {
  const endpoint = await getEndpoint();
  const pending = pendingFeatures.get(endpoint);
  if (pending) return pending;

  const request = fetchFeatures(endpoint).finally(() => pendingFeatures.delete(endpoint));
  pendingFeatures.set(endpoint, request);
  return request;
};

/** Zones the device has: "main" followed by "zone2" … up to `zone_num`. */
export const getZoneIds = async (): Promise<ZoneId[]> => {
  const zoneNum = (await getFeatures()).system?.zone_num ?? 0;
  const others = numbersUpTo(zoneNum)
    .slice(1)
    .map((n) => `zone${n}` as ZoneId);
  return ["main", ...others];
};

export const getInputIds = async (): Promise<string[]> =>
  (await getFeatures()).system?.input_list.map((input) => input.id) ?? [];

/** Zones whose func_list has `func`, e.g. "signal_info". */
export const getZonesWith = async (func: string): Promise<ZoneId[]> =>
  ((await getFeatures()).zone ?? [])
    .filter((zone) => (zone.func_list as readonly string[] | undefined)?.includes(func))
    .map((zone) => zone.id);

/** The feature description of one zone, or undefined if the device has no such zone. */
export const getZoneFeatures = async (zone: ZoneId): Promise<ZoneFeatures | undefined> =>
  (await getFeatures()).zone?.find((z) => z.id === zone);

/** The system functions the device has (e.g. "speaker_a", "dimmer"). */
export const getSystemFuncIds = async (): Promise<SystemFuncId[]> =>
  (await getFeatures()).system?.func_list ?? [];

/** The min / max / step of a system value such as "dimmer", if the device has it. */
export const getSystemRange = async (id: string): Promise<RangeStep | undefined> =>
  (await getFeatures()).system?.range_step?.find((range) => range.id === id);

/** The frequency range of a tuner band in kHz, if the tuner has the band. */
export const getTunerRange = async (band: FrequencyBand): Promise<RangeStep | undefined> =>
  (await getFeatures()).tuner?.range_step.find((range) => range.id === band);

/** Speaker pattern numbers, from 1 to the number the device reports. */
export const getSpeakerPatternNumbers = async (): Promise<number[]> =>
  numbersUpTo((await getFeatures()).system?.speaker_pattern_num ?? 0);

/** The values from `min` to `max` in `step`s. */
export const valuesInRange = ({ min, max, step }: RangeStep): number[] => {
  if (step <= 0) return [min];

  const values: number[] = [];
  // Count steps instead of adding, so decimal steps (e.g. 0.5 dB) do not drift.
  for (let i = 0; min + i * step <= max; i++) values.push(min + i * step);
  return values;
};

/** The min / max / step of a zone value such as "balance", if the zone has it. */
export const getZoneRange = async (zone: ZoneId, id: string): Promise<RangeStep | undefined> =>
  (await getZoneFeatures(zone))?.range_step.find((range) => range.id === id);

/**
 * Volume steps for up / down in a zone: 1, 2, 5 and 10 times the device's
 * smallest step, as far as they fit in the volume range.
 */
export const getVolumeSteps = async (zone: ZoneId): Promise<number[]> => {
  const range = await getZoneRange(zone, "volume");
  if (!range || range.step <= 0) return [];
  return [1, 2, 5, 10]
    .map((times) => range.step * times)
    .filter((step) => step <= range.max - range.min);
};

/** Scene numbers available in a zone, or an empty list if unknown. */
export const getSceneNumbers = async (zone: ZoneId): Promise<number[]> =>
  numbersUpTo((await getZoneFeatures(zone))?.scene_num ?? 0);

/** Playback sources the device has (tuner, Net/USB, CD). */
export const getSourceIds = async (): Promise<SourceId[]> => {
  const features = await getFeatures();
  const sources: SourceId[] = [];

  if (features.netusb) sources.push("netusb");
  if (features.tuner) sources.push("tuner");
  if (features.system?.input_list.some((input) => input.id === "cd")) sources.push("cd");

  return sources;
};

/** Functions of the tuner, including the bands it has; empty when there is no tuner. */
export const getTunerFuncIds = async (): Promise<TunerFuncId[]> =>
  (await getFeatures()).tuner?.func_list ?? [];

/** Preset numbers of a source, from 1 to the number the device reports. */
export const getPresetNumbers = async (source: PresetSource): Promise<number[]> =>
  numbersUpTo((await getFeatures())[source]?.preset.num ?? 0);

/**
 * The `band` values tuner presets are recalled with: "common" when presets
 * are shared by all bands, otherwise the bands the tuner has.
 */
export const getTunerPresetBands = async (): Promise<string[]> => {
  const tuner = (await getFeatures()).tuner;
  if (!tuner) return [];
  if (tuner.preset.type === "common") return ["common"];

  const bands: string[] = ["am", "fm", "dab"];
  return bands.filter((band) => tuner.func_list.some((func) => func === band));
};

/** Sound programs the device supports in `zone`. Empty if the request fails. */
export const getSoundProgramIds = async (zone: ZoneId): Promise<string[]> => {
  const res = await yxcGet<GetSoundProgramListResponse>(`/v1/${zone}/getSoundProgramList`);
  return res.response_code === 0 ? (res.sound_program_list ?? []) : [];
};
