import { beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { deviceOffline, features, flush, mockDevice } from "../helpers";

// Replace the UDP socket with a fake one, so tests can deliver event messages.
const handlers: Record<string, (arg: unknown) => void> = {};
const fakeSocket = {
  on: jest.fn((name: string, handler: (arg: unknown) => void) => {
    handlers[name] = handler;
    return fakeSocket;
  }),
  bind: jest.fn((_port: number, onListening?: () => void) => onListening?.()),
  close: jest.fn(),
};
const createSocket = jest.fn((_type: string) => fakeSocket);
jest.doMock("node:dgram", () => ({ createSocket }));

// Loaded after the dgram mock is in place.
let events: typeof import("../../src/yxc/events");
let refresh: typeof import("../../src/yxc/refresh");
let state: typeof import("../../src/yxc/state");

beforeAll(async () => {
  events = await import("../../src/yxc/events");
  refresh = await import("../../src/yxc/refresh");
  state = await import("../../src/yxc/state");
});

/** Delivers a UDP event message from the device. */
const receive = (data: unknown): void => {
  handlers.message(Buffer.from(typeof data === "string" ? data : JSON.stringify(data)));
};

const DEVICE = {
  "/v1/system/getFeatures": features({
    system: { zone_num: 2, input_list: [{ id: "net_radio" }] },
    tuner: undefined,
  }),
  "/v1/main/getStatus": { response_code: 0, power: "on", volume: 40, input: "hdmi1" },
  "/v1/zone2/getStatus": { response_code: 0, power: "standby" },
  "/v1/netusb/getPlayInfo": { response_code: 0, playback: "play", repeat: "off" },
  "/v1/system/getFuncStatus": { response_code: 0, speaker_a: true, dimmer: 2 },
  "/v1/netusb/getPresetInfo": {
    response_code: 0,
    preset_info: [{ input: "net_radio", text: "Jazz FM" }],
  },
  "/v1/system/getNameText": {
    response_code: 0,
    zone_list: [{ id: "main", text: "Living Room" }],
    input_list: [{ id: "hdmi1", text: "BD Player" }],
  },
};

// startSync keeps a socket and a timer for the whole run, so it is tested
// once, first; the later tests reuse that socket.
describe("startSync", () => {
  it("listens on UDP 41100, loads every zone and source, re-syncs every 5 minutes, and recovers the socket", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    const device = mockDevice(DEVICE);

    events.startSync();
    await flush();

    expect(createSocket).toHaveBeenCalledWith("udp4");
    expect(fakeSocket.bind).toHaveBeenCalledWith(41100, expect.any(Function));
    expect(device.paths()).toEqual(
      expect.arrayContaining([
        "/v1/main/getStatus",
        "/v1/zone2/getStatus",
        "/v1/netusb/getPlayInfo",
        "/v1/netusb/getPresetInfo",
      ]),
    );
    expect(device.paths()).not.toContain("/v1/tuner/getPlayInfo");
    expect(state.getState("presets").netusb).toEqual([{ input: "net_radio", text: "Jazz FM" }]);
    expect(state.getState("names")).toEqual({
      zone: { main: "Living Room" },
      input: { hdmi1: "BD Player" },
      sound_program: {},
    });
    expect(state.getState("main")).toMatchObject({ power: "on", volume: 40 });
    expect(state.getState("netusb")).toMatchObject({ playback: "play" });
    expect(state.getState("system")).toMatchObject({ speaker_a: true, dimmer: 2 });

    device.requests.length = 0;
    jest.advanceTimersByTime(5 * 60 * 1000);
    await flush();
    expect(device.paths()).toContain("/v1/main/getStatus");
    expect(createSocket).toHaveBeenCalledTimes(1);

    // When the socket fails, the next re-sync opens another one, once.
    handlers.error(new Error("bind EADDRINUSE"));
    expect(fakeSocket.close).toHaveBeenCalledTimes(1);
    expect(createSocket).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2 * 5 * 60 * 1000);
    await flush();
    expect(createSocket).toHaveBeenCalledTimes(2);
    expect(fakeSocket.bind).toHaveBeenCalledTimes(2);
  });

  it("refreshes again but keeps one socket and one timer when called again", async () => {
    const device = mockDevice(DEVICE);
    const setIntervalSpy = jest.spyOn(globalThis, "setInterval");

    events.startSync();
    await flush();

    // Call counts are cleared between tests, so these are calls made by this one.
    expect(createSocket).not.toHaveBeenCalled();
    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(device.paths()).toContain("/v1/main/getStatus");
  });

  it("loads the signal info only of zones that have it", async () => {
    const base = features({ system: { zone_num: 2, input_list: [] }, tuner: undefined });
    const device = mockDevice({
      ...DEVICE,
      "/v1/system/getFeatures": {
        ...base,
        zone: [
          { ...base.zone[0], func_list: ["power", "signal_info"] },
          { ...base.zone[1], func_list: ["power"] },
        ],
      },
      "/v1/main/getSignalInfo": { response_code: 0, audio: { error: 0, format: "", fs: "" } },
    });

    events.startSync();
    await flush();

    expect(device.paths()).toContain("/v1/main/getSignalInfo");
    expect(device.paths()).not.toContain("/v1/zone2/getSignalInfo");
  });

  it("logs instead of throwing when the device cannot be reached", async () => {
    deviceOffline();

    events.startSync();
    await flush();

    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "Initial sync failed",
      expect.objectContaining({ error: expect.any(TypeError) }),
    );
  });
});

describe("event messages", () => {
  beforeEach(() => {
    state.updateState("main", { power: "on", volume: 10, mute: false, input: "hdmi1" });
  });

  it("applies power, volume and mute from the event without a request", async () => {
    const device = mockDevice();

    receive({ main: { power: "standby", volume: 25, mute: true } });
    await flush();

    expect(state.getState("main")).toMatchObject({ power: "standby", volume: 25, mute: true });
    expect(device.requests).toHaveLength(0);
  });

  it("fetches the zone status when it reports status_updated or a new input", async () => {
    const device = mockDevice({
      "/v1/zone2/getStatus": { response_code: 0, input: "tuner", input_text: "TUNER" },
    });

    receive({ zone2: { input: "tuner" } });
    await flush();

    expect(device.paths()).toEqual(["/v1/zone2/getStatus"]);
    expect(state.getState("zone2")).toMatchObject({ input: "tuner", input_text: "TUNER" });
  });

  it("fetches the signal info when a zone reports signal_info_updated", async () => {
    const device = mockDevice({
      "/v1/main/getSignalInfo": {
        response_code: 0,
        audio: { error: 0, format: "Dolby Digital", fs: "48 kHz" },
      },
    });

    receive({ main: { signal_info_updated: true } });
    await flush();

    expect(device.paths()).toEqual(["/v1/main/getSignalInfo"]);
    expect(state.getState("main").signal).toMatchObject({ format: "Dolby Digital" });
  });

  it("fetches play info for sources whose play info changed", async () => {
    const device = mockDevice({
      "/v1/tuner/getPlayInfo": { response_code: 0, band: "fm", fm: { freq: 87500 } },
    });

    receive({ tuner: { play_info_updated: true }, netusb: { play_time: 42 } });
    await flush();

    expect(device.paths()).toEqual(["/v1/tuner/getPlayInfo"]);
    expect(state.getState("tuner")).toMatchObject({ band: "fm" });
  });

  it("fetches the preset names of sources whose presets changed, every tuner band", async () => {
    const device = mockDevice({
      "/v1/system/getFeatures": features(),
      "/v1/tuner/getPresetInfo?band=am": {
        response_code: 0,
        preset_info: [{ band: "am", number: 594, text: "" }],
      },
      "/v1/tuner/getPresetInfo?band=fm": {
        response_code: 0,
        preset_info: [{ band: "fm", number: 82500, text: "NHK-FM" }],
      },
      "/v1/netusb/getPresetInfo": { response_code: 0, preset_info: [] },
    });

    receive({ tuner: { preset_info_updated: true }, netusb: { preset_info_updated: true } });
    await flush();

    expect(device.paths()).toEqual(
      expect.arrayContaining([
        "/v1/netusb/getPresetInfo",
        "/v1/tuner/getPresetInfo?band=am",
        "/v1/tuner/getPresetInfo?band=fm",
      ]),
    );
    expect(state.getState("presets").tuner).toMatchObject({
      am: [{ band: "am", number: 594 }],
      fm: [{ band: "fm", text: "NHK-FM" }],
    });
    expect(state.getState("presets").netusb).toEqual([]);
  });

  it("keeps the other tuner bands' presets when one band fails", async () => {
    state.updateState("presets", { tuner: { am: [], fm: [] } });
    mockDevice({
      "/v1/system/getFeatures": features(),
      "/v1/tuner/getPresetInfo?band=am": { response_code: 4 },
      "/v1/tuner/getPresetInfo?band=fm": {
        response_code: 0,
        preset_info: [{ band: "fm", number: 87500, text: "" }],
      },
    });

    await refresh.refreshPresets("tuner");

    expect(state.getState("presets").tuner).toEqual({
      am: [],
      fm: [{ band: "fm", number: 87500, text: "" }],
    });
    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "status request failed",
      expect.objectContaining({ path: "/v1/tuner/getPresetInfo?band=am" }),
    );
  });

  it("stores the CD tray status from the event", () => {
    mockDevice();
    receive({ cd: { device_status: "open" } });
    expect(state.getState("cd")).toMatchObject({ device_status: "open" });
  });

  it("keeps the previous state and logs when the device rejects a status request", async () => {
    mockDevice({ "/v1/main/getStatus": { response_code: 5 } });

    receive({ main: { status_updated: true } });
    await flush();

    expect(state.getState("main")).toMatchObject({ power: "on", volume: 10 });
    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "status request failed",
      expect.objectContaining({ path: "/v1/main/getStatus", response_code: 5 }),
    );
  });

  it("logs and ignores a message that is not JSON", () => {
    const listener = jest.fn();
    const unsubscribe = state.onStateChange(listener);

    receive("not json");
    unsubscribe();

    expect(listener).not.toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "Invalid event message",
      expect.any(SyntaxError),
    );
  });
});

describe("system events", () => {
  it("fetches getFuncStatus when the system reports func_status_updated", async () => {
    const device = mockDevice({
      "/v1/system/getFuncStatus": { response_code: 0, speaker_b: false },
    });

    receive({ system: { func_status_updated: true } });
    await flush();

    expect(device.paths()).toEqual(["/v1/system/getFuncStatus"]);
    expect(state.getState("system")).toMatchObject({ speaker_b: false });
  });

  it("ignores other system events", async () => {
    const device = mockDevice();

    receive({ system: { location_info_updated: true } });
    await flush();

    expect(device.requests).toHaveLength(0);
  });

  it("fetches the names when the system reports name_text_updated", async () => {
    const device = mockDevice({
      "/v1/system/getNameText": {
        response_code: 0,
        input_list: [{ id: "hdmi2", text: "Game" }],
      },
    });

    receive({ system: { name_text_updated: true } });
    await flush();

    expect(device.paths()).toEqual(["/v1/system/getNameText"]);
    expect(state.getState("names").input).toEqual({ hdmi2: "Game" });
  });
});

describe("refreshZone / refreshSource", () => {
  it("returns the updated state", async () => {
    mockDevice({
      "/v1/zone3/getStatus": { response_code: 0, power: "on", direct: true },
      "/v1/cd/getPlayInfo": { response_code: 0, playback: "stop" },
    });

    await expect(refresh.refreshZone("zone3")).resolves.toMatchObject({ direct: true });
    await expect(refresh.refreshSource("cd")).resolves.toMatchObject({ playback: "stop" });
  });
});
