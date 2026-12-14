import { describe, expect, it } from "@jest/globals";

import { RecallPresetAction } from "../../src/actions/preset";
import { askItems, features, mockDevice, press } from "../helpers";

describe("RecallPresetAction", () => {
  it.each([
    [
      { zone: "zone2", source: "netusb", num: "12" },
      "/v1/netusb/recallPreset?zone=zone2&num=12",
    ],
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

  it("lists tuner bands, and none for Net/USB", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new RecallPresetAction();

    expect(await askItems(action, "getPresetBands", { source: "tuner" })).toEqual([
      { label: "AM", value: "am" },
      { label: "FM", value: "fm" },
    ]);
    expect(await askItems(action, "getPresetBands", { source: "netusb" })).toEqual([]);
  });

  it("lists preset numbers for the chosen source", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    const items = await askItems(new RecallPresetAction(), "getPresetNumbers", {
      source: "netusb",
    });

    expect(items).toHaveLength(40);
    expect(items?.[0]).toEqual({ label: "Preset 1", value: "1" });
  });
});
