import { describe, expect, it } from "@jest/globals";

import { SignalInfoAction, signalTitle } from "../../src/actions/signal-info";
import { getState, updateState } from "../../src/yxc/state";
import { deviceOffline, fakeKey, lastTitle, mockDevice, press } from "../helpers";

const audio = (format: string, fs: string) => ({ error: 0, format, fs, bit: "", bitrate: 0 });

describe("signalTitle", () => {
  it.each([
    ["a digital signal", audio("PCM", "48 kHz"), "PCM\n48 kHz"],
    ["a long format by its short name", audio("Dolby Digital Plus", "48 kHz"), "DD+\n48 kHz"],
    [
      "an unknown long format wrapped between words",
      audio("Multi Ch PCM Audio", "96 kHz"),
      "Multi Ch\nPCM Audio\n96 kHz",
    ],
    ["a format without a sampling frequency", audio("DTS", ""), "DTS\n-"],
    ["no digital signal (e.g. AirPlay)", audio("", ""), "Signal\n-"],
    ["an HDMI input with nothing playing", audio("---", "---"), "Signal\n-"],
    ["a signal not loaded yet", undefined, "Signal\n-"],
  ])("shows %s", (_name, signal, expected) => {
    expect(signalTitle(signal)).toBe(expected);
  });
});

describe("SignalInfoAction", () => {
  it("shows the zone's signal and follows changes", () => {
    updateState("zone2", { signal: audio("PCM", "44.1 kHz") });
    const key = fakeKey({ zone: "zone2" }, "signal-zone2");

    new SignalInfoAction().onWillAppear(key as never);
    expect(lastTitle(key)).toBe("PCM\n44.1 kHz");

    updateState("zone2", { signal: audio("Dolby Atmos", "48 kHz") });
    expect(lastTitle(key)).toBe("Dolby\nAtmos\n48 kHz");
  });

  it("reads the signal again when pressed", async () => {
    const device = mockDevice({
      "/v1/main/getSignalInfo": { response_code: 0, audio: audio("PCM", "96 kHz") },
    });

    const key = await press(new SignalInfoAction(), { zone: "main" });

    expect(device.paths()).toEqual(["/v1/main/getSignalInfo"]);
    expect(getState("main").signal).toMatchObject({ format: "PCM", fs: "96 kHz" });
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it("alerts when the device cannot be reached", async () => {
    deviceOffline();

    const key = await press(new SignalInfoAction(), { zone: "main" });

    expect(key.action.showAlert).toHaveBeenCalled();
  });
});
