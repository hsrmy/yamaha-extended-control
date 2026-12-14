import { describe, expect, it } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { ZoneFeatureAction } from "../../src/actions/zone-feature";
import { askItems, deviceOffline, fakeKey, lastState, mockDevice, press } from "../helpers";
import { updateState } from "../../src/yxc/state";

describe("ZoneFeatureAction", () => {
  it.each([
    ["pure_direct", "on", "/v1/main/setPureDirect?enable=true"],
    ["enhancer", "off", "/v1/main/setEnhancer?enable=false"],
    ["surround_3d", "on", "/v1/main/set3dSurround?enable=true"],
    ["bass_extension", "off", "/v1/main/setBassExtension?enable=false"],
    ["contents_display", "off", "/v1/main/setContentsDisplay?enable=false"],
  ])("switches %s %s without reading the status", async (feature, mode, expected) => {
    const device = mockDevice();

    await press(new ZoneFeatureAction(), { zone: "main", feature, mode });

    expect(device.paths()).toEqual([expected]);
  });

  it.each([
    [true, "false"],
    [false, "true"],
  ])("toggle reads the current value (%s) from the device and sends %s", async (current, sent) => {
    const device = mockDevice({
      "/v1/zone2/getStatus": { response_code: 0, clear_voice: current },
    });

    const key = await press(new ZoneFeatureAction(), {
      zone: "zone2",
      feature: "clear_voice",
      mode: "toggle",
    });

    expect(device.paths()).toEqual([
      "/v1/zone2/getStatus",
      `/v1/zone2/setClearVoice?enable=${sent}`,
    ]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it("defaults to toggling Direct", async () => {
    const device = mockDevice({ "/v1/main/getStatus": { response_code: 0, direct: false } });

    await press(new ZoneFeatureAction(), {});

    expect(device.paths()).toEqual(["/v1/main/getStatus", "/v1/main/setDirect?enable=true"]);
  });

  it("alerts when the device does not report the feature", async () => {
    const device = mockDevice({ "/v1/zone3/getStatus": { response_code: 0 } });

    const key = await press(new ZoneFeatureAction(), {
      zone: "zone3",
      feature: "enhancer",
      mode: "toggle",
    });

    expect(device.paths()).toEqual(["/v1/zone3/getStatus"]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("alerts when the device cannot be reached", async () => {
    deviceOffline();

    const key = await press(new ZoneFeatureAction(), { feature: "direct", mode: "toggle" });

    expect(key.action.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("zone feature failed", expect.anything());
  });

  it("shows the feature's on / off image", () => {
    updateState("zone2", { enhancer: true, direct: false });
    const action = new ZoneFeatureAction();
    const enhancer = fakeKey({ zone: "zone2", feature: "enhancer" }, "feature-enhancer");
    const direct = fakeKey({ zone: "zone2", feature: "direct" }, "feature-direct");

    action.onWillAppear(enhancer as never);
    action.onWillAppear(direct as never);

    expect(lastState(enhancer)).toBe(1);
    expect(lastState(direct)).toBe(0);
  });

  it("lists features with readable labels", async () => {
    const items = await askItems(new ZoneFeatureAction(), "getZoneFeatures");
    expect(items).toContainEqual({ label: "3D Surround", value: "surround_3d" });
    expect(items).toContainEqual({ label: "Screen Display", value: "contents_display" });
    expect(items).toHaveLength(7);
  });
});
