import type { GetZoneStatusResponse, ZoneId } from "../types/yxc";

/** Last known status of one zone, merged from getStatus and event notifications. */
export type ZoneState = Partial<Omit<GetZoneStatusResponse, "response_code">>;

type ZoneListener = (zone: ZoneId) => void;

const states = new Map<ZoneId, ZoneState>();
const listeners = new Set<ZoneListener>();

export const getZoneState = (zone: ZoneId): ZoneState => states.get(zone) ?? {};

/** Merges `patch` into the zone's state and notifies listeners. */
export const updateZoneState = (zone: ZoneId, patch: ZoneState): void => {
  states.set(zone, { ...getZoneState(zone), ...patch });
  for (const listener of listeners) listener(zone);
};

/** Calls `listener` with the zone id whenever that zone's state changes. */
export const onZoneStateChange = (listener: ZoneListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
