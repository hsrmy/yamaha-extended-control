import { createSocket, Socket } from "node:dgram";
import streamDeck from "@elgato/streamdeck";

import type { EventData, GetZoneStatusResponse, ZoneId } from "../types/yxc";
import { EVENT_PORT, getZoneIds, yxcGet } from "./client";
import { getZoneState, updateZoneState, ZoneState } from "./state";

/** Re-sends a request this often so the device keeps sending events (it times out after 10 minutes). */
const KEEP_ALIVE_MS = 5 * 60 * 1000;

const ZONE_IDS: ZoneId[] = ["main", "zone2", "zone3", "zone4"];

let socket: Socket | undefined;
let keepAlive: ReturnType<typeof setInterval> | undefined;

/**
 * Fetches `getStatus` for one zone, stores it, and returns the zone's state.
 * If the device rejects the request, the previous state is returned.
 */
export const refreshZone = async (zone: ZoneId): Promise<ZoneState> => {
  const res = await yxcGet<GetZoneStatusResponse>(`/v1/${zone}/getStatus`);

  if (res.response_code === 0) {
    updateZoneState(zone, res);
  } else {
    streamDeck.logger.error("getStatus failed", { zone, response_code: res.response_code });
  }

  return getZoneState(zone);
};

/** Fetches the status of every zone the device has. */
const refreshAll = async (): Promise<void> => {
  const zones = await getZoneIds();

  await Promise.all(
    zones.map(async (zone) => {
      try {
        await refreshZone(zone);
      } catch (error) {
        streamDeck.logger.error("refresh failed", { zone, error });
      }
    }),
  );
};

const handleEventMessage = (message: Buffer): void => {
  let data: EventData;
  try {
    data = JSON.parse(message.toString("utf8")) as EventData;
  } catch (error) {
    streamDeck.logger.error("Invalid event message", error);
    return;
  }

  for (const zone of ZONE_IDS) {
    const event = data[zone];
    if (!event) continue;

    const patch: ZoneState = {};
    if (event.power !== undefined) patch.power = event.power;
    if (event.volume !== undefined) patch.volume = event.volume;
    if (event.mute !== undefined) patch.mute = event.mute;
    if (event.input !== undefined) patch.input = event.input;
    if (Object.keys(patch).length > 0) updateZoneState(zone, patch);

    // Input names and other settings are not in the event itself, so pull them.
    if (event.status_updated || event.input !== undefined) {
      refreshZone(zone).catch((error) =>
        streamDeck.logger.error("refresh after event failed", { zone, error }),
      );
    }
  }
};

const startEventListener = (): void => {
  if (socket) return;

  socket = createSocket("udp4");
  socket.on("message", handleEventMessage);
  socket.on("error", (error) => {
    streamDeck.logger.error("Event listener error", error);
  });
  socket.bind(EVENT_PORT, () => {
    streamDeck.logger.info(`Listening for YXC events on UDP ${EVENT_PORT}`);
  });
};

/**
 * Starts syncing with the device: listens for events, loads the current
 * status, and keeps the event subscription alive. Safe to call again after
 * the device address changes: it refreshes, and starts the listener and
 * timer only once.
 */
export const startSync = (): void => {
  startEventListener();

  refreshAll().catch((error) => streamDeck.logger.error("Initial sync failed", error));

  keepAlive ??= setInterval(() => {
    refreshAll().catch((error) => streamDeck.logger.error("Keep-alive failed", error));
  }, KEEP_ALIVE_MS);
};
