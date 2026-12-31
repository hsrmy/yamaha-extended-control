import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { presetName, RecallPresetAction } from "../../src/actions/preset";
import { updateState } from "../../src/yxc/state";
import {
  askItems,
  deviceOffline,
  fakeKey,
  features,
  lastTitle,
  mockDevice,
  press,
} from "../helpers";

describe("RecallPresetAction", () => {
  it.each([
    [{ zone: "zone2", source: "netusb", num: "12" }, "/v1/netusb/recallPreset?zone=zone2&num=12"],
    [
      { zone: "main", source: "tuner", band: "fm", num: "3" },
      "/v1/tuner/recallPreset?zone=main&band=fm&num=3",
    ],
    [{ band: "common", num: "1" }, "/v1/tuner/recallPreset?zone=main&band=common&num=1"],
    [{ operation: "store", source: "tuner", num: "5" }, "/v1/tuner/storePreset?num=5"],
    [{ operation: "store", source: "netusb", num: "7" }, "/v1/netusb/storePreset?num=7"],
  ])("sends %j", async (settings, expected) => {
    const device = mockDevice();

    const key = await press(new RecallPresetAction(), settings);

    expect(device.paths()).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["no number", { source: "netusb" }],
    ["a tuner preset without a band", { source: "tuner", num: "2" }],
  ])("alerts without a request for %s", async (_name, settings) => {
    const device = mockDevice();

    const key = await press(new RecallPresetAction(), settings);

    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("offers recall and store", async () => {
    expect(await askItems(new RecallPresetAction(), "getPresetOperations")).toEqual([
      { label: "Recall", value: "recall" },
      { label: "Store current (overwrites)", value: "store" },
    ]);
  });

  it.each([
    ["both", features(), ["tuner", "netusb"]],
    ["no tuner", features({ tuner: undefined }), ["netusb"]],
  ])("lists the sources of a device with %s", async (_name, body, expected) => {
    mockDevice({ "/v1/system/getFeatures": body });

    const items = await askItems(new RecallPresetAction(), "getPresetSources");

    expect(items?.map((item) => (item as { value: string }).value)).toEqual(expected);
  });

  it("lists every source when the device cannot be asked", async () => {
    deviceOffline();

    expect(await askItems(new RecallPresetAction(), "getPresetSources")).toHaveLength(2);
  });

  it("lists tuner bands, and says Net/USB does not use them", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new RecallPresetAction();

    expect(await askItems(action, "getPresetBands", { source: "tuner" })).toEqual([
      { label: "AM", value: "am" },
      { label: "FM", value: "fm" },
    ]);
    expect(await askItems(action, "getPresetBands", { source: "netusb" })).toEqual([
      { label: "Not used for Net/USB", value: "", disabled: true },
    ]);
  });

  it("lists preset numbers for the chosen source", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    const items = await askItems(new RecallPresetAction(), "getPresetNumbers", {
      source: "netusb",
    });

    expect(items).toHaveLength(40);
    expect(items?.[0]).toEqual({ label: "Preset 1", value: "1" });
  });

  it("labels the preset list with the stored names, loaded when the list is opened", async () => {
    const device = mockDevice({
      "/v1/system/getFeatures": features({ netusb: { preset: { num: 3 } } }),
      "/v1/netusb/getPresetInfo": {
        response_code: 0,
        preset_info: [
          { input: "net_radio", text: "Jazz FM" },
          { input: "unknown", text: "" },
          { input: "server", text: "" },
        ],
      },
    });

    const items = await askItems(new RecallPresetAction(), "getPresetNumbers", {
      source: "netusb",
    });

    expect(device.paths()).toContain("/v1/netusb/getPresetInfo");
    expect(items).toEqual([
      { label: "1: Jazz FM", value: "1" },
      { label: "2: (empty)", value: "2" },
      { label: "3: server", value: "3" },
    ]);
  });
});

describe("preset lists when the key's settings change", () => {
  /** The datasource events sent to the Property Inspector after `settings` arrive. */
  const sentAfter = async (action: RecallPresetAction, settings: object): Promise<string[]> => {
    const send = jest.mocked(streamDeck.ui.sendToPropertyInspector);
    send.mockClear();
    await action.onDidReceiveSettings(fakeKey(settings, "preset-lists") as never);
    return send.mock.calls.map(([payload]) => (payload as { event: string }).event).sort();
  };

  it("sends the bands and numbers again when the source changes, and only then", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new RecallPresetAction();
    action.onWillAppear(fakeKey({ zone: "main", source: "tuner" }, "preset-lists") as never);

    expect(await sentAfter(action, { zone: "main", source: "netusb" })).toEqual([
      "getPresetBands",
      "getPresetNumbers",
    ]);
    expect(await sentAfter(action, { zone: "main", source: "netusb", num: "1" })).toEqual([]);
  });

  it("sends the numbers again when the band changes", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new RecallPresetAction();
    action.onWillAppear(fakeKey({ source: "tuner", band: "am" }, "preset-lists") as never);

    expect(await sentAfter(action, { source: "tuner", band: "fm" })).toEqual(["getPresetNumbers"]);
  });
});

describe("presetName", () => {
  const presets = {
    netusb: [{ input: "net_radio", text: "Jazz FM" }],
    tuner: {
      fm: [
        { band: "fm" as const, number: 82500, text: "NHK-FM" },
        { band: "fm" as const, number: 87500, text: "" },
        { band: "unknown" as const, number: 0 },
      ],
      am: [{ band: "am" as const, number: 594, text: "" }],
      common: [{ band: "dab" as const, number: 1, text: "" }],
    },
  };

  it.each([
    ["Net/USB text", { source: "netusb" }, 1, "Jazz FM"],
    ["Net/USB not loaded", { source: "netusb" }, 2, undefined],
    ["tuner text", { source: "tuner", band: "fm" }, 1, "NHK-FM"],
    ["FM frequency", { source: "tuner", band: "fm" }, 2, "FM 87.50"],
    ["empty tuner preset", { source: "tuner", band: "fm" }, 3, null],
    ["AM frequency", { source: "tuner", band: "am" }, 1, "AM 594"],
    ["DAB without text", { source: "tuner", band: "common" }, 1, "DAB"],
    ["tuner key without a band", { source: "tuner" }, 1, undefined],
  ] as const)("%s", (_name, settings, num, expected) => {
    expect(presetName(presets, settings, num)).toBe(expected);
  });
});

describe("preset key titles", () => {
  it("shows the preset's name, and follows changes to the presets", () => {
    updateState("presets", { tuner: { fm: [{ band: "fm", number: 82500, text: "NHK-FM" }] } });
    const action = new RecallPresetAction();
    const key = fakeKey({ source: "tuner", band: "fm", num: "1" });

    action.onWillAppear(key as never);
    expect(lastTitle(key)).toBe("P1\nNHK-FM");

    updateState("presets", { tuner: { fm: [{ band: "fm", number: 87500, text: "" }] } });
    expect(lastTitle(key)).toBe("P1\nFM 87.50");
  });

  it.each([
    ["an unknown preset", { source: "netusb", num: "9" }, "Preset\n9"],
    ["store", { source: "netusb", operation: "store", num: "2" }, "Store\nP2"],
  ])("shows the number for %s", (_name, settings, expected) => {
    const key = fakeKey(settings);

    new RecallPresetAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });

  it("shows nothing until a number is chosen", () => {
    const key = fakeKey({ source: "netusb" });

    new RecallPresetAction().onWillAppear(key as never);

    expect(key.action.setTitle).not.toHaveBeenCalled();
  });
});
