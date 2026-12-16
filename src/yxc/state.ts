import type {
  GetCdPlayInfoResponse,
  GetFuncStatusResponse,
  GetNetusbPlayInfoResponse,
  GetTunerPlayInfoResponse,
  GetZoneStatusResponse,
  SignalAudio,
  NetusbPresetItem,
  SourceId,
  TunerPresetItem,
  ZoneId,
} from "../types/yxc";

type Status<T> = Partial<Omit<T, "response_code">>;

/** Last known status of one zone, merged from getStatus and event notifications. */
export type ZoneState = Status<GetZoneStatusResponse> & {
  /** The input's audio signal, from getSignalInfo. */
  signal?: SignalAudio;
};
export type NetusbState = Status<GetNetusbPlayInfoResponse>;
export type TunerState = Status<GetTunerPlayInfoResponse>;
export type CdState = Status<GetCdPlayInfoResponse>;
/** Device-wide settings from system/getFuncStatus (speakers, HDMI out, dimmer, …). */
export type SystemState = Status<GetFuncStatusResponse>;

/**
 * Preset lists from getPresetInfo. The tuner keeps one list per `band` value
 * it is queried with ("common", or "am" / "fm" / "dab").
 */
export type PresetState = {
  netusb?: NetusbPresetItem[];
  tuner?: Partial<Record<string, TunerPresetItem[]>>;
};

/** Names set on the device (getNameText), by id, e.g. `input.hdmi1` → "BD Player". */
export type NameState = {
  zone?: Partial<Record<string, string>>;
  input?: Partial<Record<string, string>>;
  sound_program?: Partial<Record<string, string>>;
};

/** The state kept for each zone, each playback source, the system, the presets and the names. */
export type TopicState = { [Z in ZoneId]: ZoneState } & {
  netusb: NetusbState;
  tuner: TunerState;
  cd: CdState;
  system: SystemState;
  presets: PresetState;
  names: NameState;
};

/** A zone, a playback source, the system, the presets or the names, whose state is tracked. */
export type Topic = ZoneId | SourceId | "system" | "presets" | "names";

type Listener = (topic: Topic) => void;

const states = new Map<Topic, object>();
const listeners = new Set<Listener>();

export const getState = <K extends Topic>(topic: K): TopicState[K] => states.get(topic) ?? {};

/** Merges `patch` into the topic's state and notifies listeners. */
export const updateState = <K extends Topic>(topic: K, patch: TopicState[K]): void => {
  states.set(topic, { ...getState(topic), ...patch });
  for (const listener of listeners) listener(topic);
};

/** Calls `listener` with the topic whenever its state changes. */
export const onStateChange = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
