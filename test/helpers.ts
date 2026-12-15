import { jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

/** Base URL for the device address the streamDeck mock returns (192.0.2.1:80). */
export const BASE_URL = "http://192.0.2.1/YamahaExtendedControl";

type Recorded = { path: string; headers: Record<string, string> };

/**
 * Replaces `fetch` with a fake YXC device. `responses` maps a path such as
 * "/v1/main/getStatus" (with or without its query) to the JSON body; any
 * other path answers `{ response_code: 0 }`.
 */
export const mockDevice = (responses: Record<string, unknown> = {}) => {
  const requests: Recorded[] = [];

  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    const path = url.startsWith(BASE_URL) ? url.slice(BASE_URL.length) : url;
    requests.push({ path, headers: (init?.headers ?? {}) as Record<string, string> });

    const pathname = path.split("?")[0];
    const body = responses[path] ?? responses[pathname] ?? { response_code: 0 };
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    });
  });

  return {
    requests,
    /** Paths requested so far, in order. */
    paths: () => requests.map((r) => r.path),
  };
};

/** Makes every request fail as if the device were offline. */
export const deviceOffline = (): void => {
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
};

/** A fake key with the given settings, shaped like the SDK's event objects. */
export const fakeKey = <T extends object>(settings: T, id = "key-1") => {
  const action = {
    id,
    showOk: jest.fn(),
    showAlert: jest.fn(),
    setTitle: jest.fn(async (_title: string) => undefined),
    setState: jest.fn(async (_state: 0 | 1) => undefined),
    isKey: () => true,
    isDial: () => false,
    getSettings: jest.fn(async () => settings),
  };

  return { action, payload: { settings } };
};

// Stream Deck event objects are only partly faked, hence the `never` casts.
type KeyHandlers = {
  onKeyDown(ev: never): void | Promise<void>;
  onKeyUp?(ev: never): void | Promise<void>;
  onSendToPlugin(ev: never): void | Promise<void>;
};

/** Presses a key with the given settings and returns the key (for showOk / showAlert). */
export const press = async (action: KeyHandlers, settings: object) => {
  const key = fakeKey(settings);
  await action.onKeyDown(key as never);
  return key;
};

/** Releases a key with the given settings and returns the key. */
export const release = async (action: KeyHandlers, settings: object) => {
  const key = fakeKey(settings);
  await action.onKeyUp?.(key as never);
  return key;
};

/** Asks the action for a Property Inspector list and returns the items it sent back. */
export const askItems = async (action: KeyHandlers, event: string, settings: object = {}) => {
  const send = jest.mocked(streamDeck.ui.sendToPropertyInspector);
  send.mockClear();
  await action.onSendToPlugin({ action: fakeKey(settings).action, payload: { event } } as never);
  const payload = send.mock.calls.at(-1)?.[0] as { event: string; items: unknown[] } | undefined;
  return payload?.items;
};

/** The last title set on a fake key. */
export const lastTitle = (key: ReturnType<typeof fakeKey>): string | undefined =>
  key.action.setTitle.mock.calls.at(-1)?.[0];

/** The last state (0 = off image, 1 = on image) set on a fake key. */
export const lastState = (key: ReturnType<typeof fakeKey>): 0 | 1 | undefined =>
  key.action.setState.mock.calls.at(-1)?.[0];

/** Lets pending promise callbacks (e.g. a fetch that was not awaited) run. */
export const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
};

/** getFeatures response body for a device with the given parts. */
export const features = (overrides: Record<string, unknown> = {}) => ({
  response_code: 0,
  system: {
    zone_num: 2,
    input_list: [{ id: "hdmi1" }, { id: "net_radio" }, { id: "cd" }],
    func_list: ["speaker_a", "speaker_b", "hdmi_out_1", "dimmer", "wired_lan"],
    range_step: [{ id: "dimmer", min: -1, max: 2, step: 1 }],
    speaker_pattern_num: 2,
  },
  zone: [
    {
      id: "main",
      scene_num: 4,
      range_step: [
        { id: "volume", min: 0, max: 161, step: 1 },
        { id: "balance", min: -10, max: 10, step: 1 },
        { id: "tone_control", min: -12, max: 12, step: 2 },
        { id: "subwoofer_volume", min: -6, max: 6, step: 1 },
        { id: "actual_volume_db", min: -80.5, max: 16.5, step: 0.5 },
        { id: "actual_volume_numeric", min: 0, max: 97, step: 0.5 },
      ],
      tone_control_mode_list: ["manual", "auto", "bypass"],
      audio_select_list: ["auto", "hdmi", "unavailable"],
      surr_decoder_type_list: ["toggle", "dolby_surround"],
      cursor_list: ["up", "down", "select", "return"],
      menu_list: ["on_screen", "top_menu"],
      actual_volume_mode_list: ["db", "numeric"],
    },
    { id: "zone2", range_step: [] },
  ],
  tuner: { func_list: ["am", "fm"], preset: { type: "separate", num: 30 } },
  netusb: { preset: { num: 40 } },
  ...overrides,
});
