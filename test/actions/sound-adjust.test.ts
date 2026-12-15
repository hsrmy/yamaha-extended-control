import { describe, expect, it } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { SoundAdjustAction } from "../../src/actions/sound-adjust";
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

/** A device whose main zone reports `status` (ranges come from `features()`). */
const deviceWith = (status: Record<string, unknown>) =>
  mockDevice({
    "/v1/system/getFeatures": features(),
    "/v1/main/getStatus": { response_code: 0, ...status },
  });

/** The set* request the key sent, after reading the status and features. */
const setRequest = (device: ReturnType<typeof mockDevice>) =>
  device.paths().filter((path) => !/getStatus|getFeatures/.test(path));

describe("SoundAdjustAction", () => {
  it.each([
    ["balance", "up", { balance: 3 }, "/v1/main/setBalance?value=4"],
    ["balance", "down", { balance: 3 }, "/v1/main/setBalance?value=2"],
    ["subwoofer_volume", "up", { subwoofer_volume: 0 }, "/v1/main/setSubwooferVolume?volume=1"],
    // Tone control steps by 2 on this device.
    ["bass", "up", { tone_control: { bass: -2 } }, "/v1/main/setToneControl?bass=0"],
    ["treble", "down", { tone_control: { treble: 4 } }, "/v1/main/setToneControl?treble=2"],
  ])("%s %s steps from the current value", async (parameter, direction, status, expected) => {
    const device = deviceWith(status);

    const key = await press(new SoundAdjustAction(), { zone: "main", parameter, direction });

    expect(setRequest(device)).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["up", 10, "/v1/main/setBalance?value=10"],
    ["down", -10, "/v1/main/setBalance?value=-10"],
  ])("stays within the range when going %s at %d", async (direction, value, expected) => {
    const device = deviceWith({ balance: value });

    await press(new SoundAdjustAction(), { zone: "main", parameter: "balance", direction });

    expect(setRequest(device)).toEqual([expected]);
  });

  it("alerts when the device has no range for the value", async () => {
    // features() has no equalizer range.
    const device = deviceWith({ equalizer: { low: 0 } });

    const key = await press(new SoundAdjustAction(), {
      zone: "main",
      parameter: "low",
      direction: "up",
    });

    expect(setRequest(device)).toEqual([]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("alerts when the device does not report the current value", async () => {
    // zone3 has no state yet (main keeps values from the tests above).
    const device = mockDevice({
      "/v1/system/getFeatures": features(),
      "/v1/zone3/getStatus": { response_code: 0 },
    });

    const key = await press(new SoundAdjustAction(), { zone: "zone3", parameter: "balance" });

    expect(setRequest(device)).toEqual([]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("alerts when the device cannot be reached", async () => {
    deviceOffline();

    const key = await press(new SoundAdjustAction(), { zone: "main", parameter: "balance" });

    expect(key.action.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("sound adjust failed", expect.anything());
  });

  it.each([
    [{ parameter: "dialogue_level" }, { dialogue_level: 2 }, "Dialogue Lvl\n2"],
    [{ parameter: "dialogue_lift" }, { dialogue_lift: 1 }, "Dialogue Lift\n1"],
    [{ parameter: "mid" }, { equalizer: { mid: -3 } }, "Mid\n-3"],
    [{ parameter: "high" }, { equalizer: { high: 0 } }, "High\n0"],
    [{}, {}, "Balance\n-"],
  ] as const)("shows %j", (settings, zoneState, expected) => {
    updateState("zone4", { balance: undefined, ...zoneState });
    const key = fakeKey({ zone: "zone4", ...settings }, `adjust-${expected}`);

    new SoundAdjustAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });

  it("offers only the parameters whose range the zone reports", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    const items = await askItems(new SoundAdjustAction(), "getSoundParameters", { zone: "main" });

    // features() has ranges for balance, tone_control and subwoofer_volume.
    expect(items?.map((item) => (item as { value: string }).value)).toEqual([
      "balance",
      "subwoofer_volume",
      "bass",
      "treble",
    ]);
  });

  it("lists the parameters and directions", async () => {
    mockDevice();
    const action = new SoundAdjustAction();

    expect(await askItems(action, "getSoundParameters")).toContainEqual({
      label: "Subwoofer",
      value: "subwoofer_volume",
    });
    expect(await askItems(action, "getAdjustDirections")).toEqual([
      { label: "Up", value: "up" },
      { label: "Down", value: "down" },
    ]);
  });
});
