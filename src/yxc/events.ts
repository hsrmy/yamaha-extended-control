import { createSocket, Socket } from "node:dgram";
import streamDeck from "@elgato/streamdeck";

import type {
  BaseResponse,
  EventData,
  GetNameTextResponse,
  GetNetusbPresetInfoResponse,
  GetSignalInfoResponse,
  NameTextItem,
  PresetSource,
  GetTunerPresetInfoResponse,
  SourceId,
  TunerPresetItem,
  ZoneId,
} from "../types/yxc";
import {
  EVENT_PORT,
  getSourceIds,
  getTunerPresetBands,
  getZoneIds,
  getZonesWith,
  yxcGet,
} from "./client";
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

/** Re-sends a request this often so the device keeps sending events (it times out after 10 minutes). */
const KEEP_ALIVE_MS = 5 * 60 * 1000;

const ZONE_IDS: ZoneId[] = ["main", "zone2", "zone3", "zone4"];

/** Zone values that events carry themselves, so no request is needed. */
const EVENT_FIELDS = ["power", "volume", "mute", "input"] as const;

let socket: Socket | undefined;
let keepAlive: ReturnType<typeof setInterval> | undefined;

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

const PRESET_SOURCES: readonly PresetSource[] = ["netusb", "tuner"];

const PLAYBACK_SOURCES: readonly SourceId[] = ["netusb", "tuner", "cd"];

const isPresetSource = (source: SourceId): source is PresetSource =>
  (PRESET_SOURCES as readonly SourceId[]).includes(source);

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

const logged =
  (label: string, context: Record<string, unknown>) =>
  (error: unknown): void => {
    streamDeck.logger.error(label, { ...context, error });
  };

/** Fetches the status of the system and of every zone and playback source the device has. */
const refreshAll = async (): Promise<void> => {
  const [zones, sources, signalZones] = await Promise.all([
    getZoneIds(),
    getSourceIds(),
    getZonesWith("signal_info"),
  ]);

  await Promise.all([
    refreshSystem().catch(logged("refresh failed", { topic: "system" })),
    refreshNames().catch(logged("refresh failed", { topic: "names" })),
    ...zones.map((zone) => refreshZone(zone).catch(logged("refresh failed", { zone }))),
    ...signalZones.map((zone) =>
      refreshSignal(zone).catch(logged("refresh failed", { zone, topic: "signal" })),
    ),
    ...sources.map((source) => refreshSource(source).catch(logged("refresh failed", { source }))),
    ...sources
      .filter(isPresetSource)
      .map((source) => refreshPresets(source).catch(logged("refresh failed", { presets: source }))),
  ]);
};

const handleZoneEvents = (data: EventData): void => {
  for (const zone of ZONE_IDS) {
    const event = data[zone];
    if (!event) continue;

    const patch: ZoneState = Object.fromEntries(
      EVENT_FIELDS.filter((field) => event[field] !== undefined).map((field) => [
        field,
        event[field],
      ]),
    );
    if (Object.keys(patch).length > 0) updateState(zone, patch);

    // Input names and other settings are not in the event itself, so pull them.
    if (event.status_updated || event.input !== undefined) {
      refreshZone(zone).catch(logged("refresh after event failed", { zone }));
    }
    if (event.signal_info_updated) {
      refreshSignal(zone).catch(logged("refresh after event failed", { zone, topic: "signal" }));
    }
  }
};

const handleSystemEvents = (data: EventData): void => {
  if (data.system?.func_status_updated) {
    refreshSystem().catch(logged("refresh after event failed", { topic: "system" }));
  }
  if (data.system?.name_text_updated) {
    refreshNames().catch(logged("refresh after event failed", { topic: "names" }));
  }
};

const handleSourceEvents = (data: EventData): void => {
  if (data.cd?.device_status !== undefined) {
    updateState("cd", { device_status: data.cd.device_status });
  }

  // Playback details are not in the events, so pull them when they change.
  // play_time updates (every second during playback) are ignored.
  for (const source of PLAYBACK_SOURCES) {
    if (data[source]?.play_info_updated) {
      refreshSource(source).catch(logged("refresh after event failed", { source }));
    }
  }

  for (const source of PRESET_SOURCES) {
    if (data[source]?.preset_info_updated) {
      refreshPresets(source).catch(logged("refresh after event failed", { presets: source }));
    }
  }
};

const handleEventMessage = (message: Buffer): void => {
  let data: EventData;
  try {
    data = JSON.parse(message.toString("utf8")) as EventData;
  } catch (error) {
    streamDeck.logger.error("Invalid event message", error);
    return;
  }

  handleSystemEvents(data);
  handleZoneEvents(data);
  handleSourceEvents(data);
};

const handleSocketError = (error: Error): void => {
  streamDeck.logger.error("Event listener error", error);
};

const handleListening = (): void => {
  streamDeck.logger.info(`Listening for YXC events on UDP ${EVENT_PORT}`);
};

const startEventListener = (): void => {
  if (socket) return;

  socket = createSocket("udp4");
  socket.on("message", handleEventMessage);
  socket.on("error", handleSocketError);
  socket.bind(EVENT_PORT, handleListening);
};

/** Re-subscribes to events and refreshes the state before the device's 10-minute timeout. */
const keepSubscriptionAlive = (): void => {
  refreshAll().catch(logged("Keep-alive failed", {}));
};

/**
 * Starts syncing with the device: listens for events, loads the current
 * status, and keeps the event subscription alive. Safe to call again after
 * the device address changes: it refreshes, and starts the listener and
 * timer only once.
 */
export const startSync = (): void => {
  startEventListener();

  refreshAll().catch(logged("Initial sync failed", {}));

  keepAlive ??= setInterval(keepSubscriptionAlive, KEEP_ALIVE_MS);
};
