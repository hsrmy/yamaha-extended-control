import type {
  GetCdPlayInfoResponse,
  GetNetusbPlayInfoResponse,
  GetTunerPlayInfoResponse,
  GetZoneStatusResponse,
  SourceId,
  ZoneId,
} from "../types/yxc";

type Status<T> = Partial<Omit<T, "response_code">>;

/** Last known status of one zone, merged from getStatus and event notifications. */
export type ZoneState = Status<GetZoneStatusResponse>;
export type NetusbState = Status<GetNetusbPlayInfoResponse>;
export type TunerState = Status<GetTunerPlayInfoResponse>;
export type CdState = Status<GetCdPlayInfoResponse>;

/** The state kept for each zone and each playback source. */
export type TopicState = { [Z in ZoneId]: ZoneState } & {
  netusb: NetusbState;
  tuner: TunerState;
  cd: CdState;
};

/** A zone or a playback source whose state is tracked. */
export type Topic = ZoneId | SourceId;

type Listener = (topic: Topic) => void;

const states = new Map<Topic, object>();
const listeners = new Set<Listener>();

export const getState = <K extends Topic>(topic: K): TopicState[K] =>
  (states.get(topic) ?? {}) as TopicState[K];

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
