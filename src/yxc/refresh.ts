import streamDeck from "@elgato/streamdeck";

import type {
  BaseResponse,
  GetNameTextResponse,
  GetNetusbPresetInfoResponse,
  GetSignalInfoResponse,
  GetTunerPresetInfoResponse,
  NameTextItem,
  PresetSource,
  SourceId,
  TunerPresetItem,
  ZoneId,
} from "../types/yxc";
import { getTunerPresetBands, yxcGet } from "./client";
import {
  getState,
  NameState,
  PresetState,
  SystemState,
  Topic,
  TopicState,
  updateState,
  ZoneState,
} from "./state";

/** GETs a status path; undefined (and logged) when the device rejects it. */
const fetchStatus = async <T extends BaseResponse>(path: string): Promise<T | undefined> => {
  const res = await yxcGet<T>(path);
  if (res.response_code === 0) return res;

  streamDeck.logger.error("status request failed", { path, response_code: res.response_code });
  return undefined;
};

/**
 * GETs a status path, stores the result under `topic`, and returns the
 * topic's state. If the device rejects the request, the previous state is
 * returned.
 */
const refresh = async <K extends Topic>(topic: K, path: string): Promise<TopicState[K]> => {
  const res = await fetchStatus<BaseResponse & TopicState[K]>(path);
  if (res) updateState(topic, res);
  return getState(topic);
};

/** Fetches `getStatus` for one zone and returns its state. */
export const refreshZone = (zone: ZoneId): Promise<ZoneState> =>
  refresh(zone, `/v1/${zone}/getStatus`);

/** Fetches the audio signal of one zone's input into the zone state, and returns that state. */
export const refreshSignal = async (zone: ZoneId): Promise<ZoneState> => {
  const res = await fetchStatus<GetSignalInfoResponse>(`/v1/${zone}/getSignalInfo`);
  if (res?.audio) updateState(zone, { signal: res.audio });
  return getState(zone);
};

/** Fetches `getPlayInfo` for one playback source and returns its state. */
export const refreshSource = <S extends SourceId>(source: S): Promise<TopicState[S]> =>
  refresh(source, `/v1/${source}/getPlayInfo`);

/** Fetches the device-wide settings (`getFuncStatus`) and returns them. */
export const refreshSystem = (): Promise<SystemState> =>
  refresh("system", "/v1/system/getFuncStatus");

const fetchTunerPresets = async (band: string): Promise<TunerPresetItem[] | undefined> => {
  const res = await fetchStatus<GetTunerPresetInfoResponse>(`/v1/tuner/getPresetInfo?band=${band}`);
  return res && (res.preset_info ?? []);
};

/** Fetches the preset names of a source (every preset band of the tuner) and returns them. */
export const refreshPresets = async (source: PresetSource): Promise<PresetState> => {
  if (source === "netusb") {
    const res = await fetchStatus<GetNetusbPresetInfoResponse>("/v1/netusb/getPresetInfo");
    if (res) updateState("presets", { netusb: res.preset_info ?? [] });
    return getState("presets");
  }

  const bands = await getTunerPresetBands();
  const lists = await Promise.all(bands.map(fetchTunerPresets));
  const fetched = Object.fromEntries(
    bands.flatMap((band, i) => (lists[i] ? [[band, lists[i]]] : [])),
  );
  if (Object.keys(fetched).length > 0) {
    updateState("presets", { tuner: { ...getState("presets").tuner, ...fetched } });
  }
  return getState("presets");
};

const byId = (items: NameTextItem[] | undefined): Partial<Record<string, string>> =>
  Object.fromEntries((items ?? []).map((item) => [item.id, item.text]));

/** Fetches the zone, input and sound program names set on the device, and returns them. */
export const refreshNames = async (): Promise<NameState> => {
  const res = await fetchStatus<GetNameTextResponse>("/v1/system/getNameText");
  if (res) {
    updateState("names", {
      zone: byId(res.zone_list),
      input: byId(res.input_list),
      sound_program: byId(res.sound_program_list),
    });
  }
  return getState("names");
};
