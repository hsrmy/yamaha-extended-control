import { describe, expect, it } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { NOT_AVAILABLE } from "../../src/actions/base";
import { SystemSettingAction } from "../../src/actions/system-setting";
import { SetDimmerAction } from "../../src/actions/dimmer";
import { SetSpeakerPatternAction } from "../../src/actions/speaker-pattern";
import { updateState } from "../../src/yxc/state";
import {
  askItems,
  deviceOffline,
  fakeKey,
  features,
  lastState,
  lastTitle,
  mockDevice,
  press,
} from "../helpers";

/** Shows a key with `settings` and returns its title. */
const titleOf = (
  action: { onWillAppear(ev: never): void; onWillDisappear(ev: never): void },
  settings: object,
): string | undefined => {
  const key = fakeKey(settings, `system-${JSON.stringify(settings)}`);
  action.onWillAppear(key as never);
  action.onWillDisappear(key as never);
  return lastTitle(key);
};

describe("SystemSettingAction", () => {
  it.each([
    ["speaker_b", "on", "/v1/system/setSpeakerB?enable=true"],
    ["hdmi_out_2", "off", "/v1/system/setHdmiOut2?enable=false"],
    ["party_mode", "on", "/v1/system/setPartyMode?enable=true"],
    ["zone_b_volume_sync", "off", "/v1/system/setZoneBVolumeSync?enable=false"],
  ])("switches %s %s", async (setting, mode, expected) => {
    const device = mockDevice();

    const key = await press(new SystemSettingAction(), { setting, mode });

    expect(device.paths()).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it("toggle reads getFuncStatus first", async () => {
    const device = mockDevice({
      "/v1/system/getFuncStatus": { response_code: 0, speaker_a: true },
    });

    await press(new SystemSettingAction(), { setting: "speaker_a", mode: "toggle" });

    expect(device.paths()).toEqual([
      "/v1/system/getFuncStatus",
      "/v1/system/setSpeakerA?enable=false",
    ]);
  });

  it("alerts when the device does not report the setting", async () => {
    const device = mockDevice({ "/v1/system/getFuncStatus": { response_code: 0 } });

    const key = await press(new SystemSettingAction(), { setting: "ir_sensor", mode: "toggle" });

    expect(device.paths()).toEqual(["/v1/system/getFuncStatus"]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("alerts when the device cannot be reached", async () => {
    deviceOffline();

    const key = await press(new SystemSettingAction(), { setting: "speaker_a" });

    expect(key.action.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "system setting failed",
      expect.anything(),
    );
  });

  it("lists only the settings the device has", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    expect(await askItems(new SystemSettingAction(), "getSystemSettings")).toEqual([
      { label: "Speaker A", value: "speaker_a" },
      { label: "Speaker B", value: "speaker_b" },
      { label: "HDMI OUT 1", value: "hdmi_out_1" },
    ]);
  });

  it("shows the setting's state", () => {
    updateState("system", { hdmi_out_1: true });
    expect(titleOf(new SystemSettingAction(), { setting: "hdmi_out_1" })).toBe("HDMI OUT 1\nON");
  });

  it("shows the setting's on / off image", () => {
    updateState("system", { speaker_b: false });
    const key = fakeKey({ setting: "speaker_b" }, "system-image");

    new SystemSettingAction().onWillAppear(key as never);

    expect(lastState(key)).toBe(0);
  });
});

describe("SetDimmerAction", () => {
  it("sends the chosen value, including -1 for auto", async () => {
    const device = mockDevice();

    await press(new SetDimmerAction(), { value: "-1" });
    await press(new SetDimmerAction(), { value: "2" });

    expect(device.paths()).toEqual([
      "/v1/system/setDimmer?value=-1",
      "/v1/system/setDimmer?value=2",
    ]);
  });

  it("alerts without a request when no value is chosen", async () => {
    const device = mockDevice();
    const key = await press(new SetDimmerAction(), {});
    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("lists the device's range, with -1 as Auto", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    expect(await askItems(new SetDimmerAction(), "getDimmerValues")).toEqual([
      { label: "Auto", value: "-1" },
      { label: "0", value: "0" },
      { label: "1", value: "1" },
      { label: "2", value: "2" },
    ]);
  });

  it("shows that a device without a dimmer has no values", async () => {
    mockDevice({ "/v1/system/getFeatures": features({ system: { zone_num: 1, input_list: [] } }) });
    expect(await askItems(new SetDimmerAction(), "getDimmerValues")).toEqual([NOT_AVAILABLE]);
  });

  it.each([
    [-1, "Dimmer\nAuto"],
    [3, "Dimmer\n3"],
  ])("shows %d as %j", (dimmer, expected) => {
    updateState("system", { dimmer });
    expect(titleOf(new SetDimmerAction(), {})).toBe(expected);
  });
});

describe("SetSpeakerPatternAction", () => {
  it("sends the chosen pattern", async () => {
    const device = mockDevice();
    await press(new SetSpeakerPatternAction(), { num: "2" });
    expect(device.paths()).toEqual(["/v1/system/setSpeakerPattern?num=2"]);
  });

  it("alerts without a request when no pattern is chosen", async () => {
    const device = mockDevice();
    const key = await press(new SetSpeakerPatternAction(), {});
    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("lists the device's patterns and shows the current one", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    expect(await askItems(new SetSpeakerPatternAction(), "getSpeakerPatterns")).toEqual([
      { label: "Pattern 1", value: "1" },
      { label: "Pattern 2", value: "2" },
    ]);

    updateState("system", { speaker_pattern: 2 });
    expect(titleOf(new SetSpeakerPatternAction(), {})).toBe("Speakers\n2");
  });
});
