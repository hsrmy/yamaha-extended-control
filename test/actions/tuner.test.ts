import { describe, expect, it } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { TunerAction } from "../../src/actions/tuner";
import { updateState } from "../../src/yxc/state";
import { NOT_AVAILABLE } from "../../src/actions/base";
import {
  askItems,
  deviceOffline,
  fakeKey,
  features,
  lastTitle,
  mockDevice,
  press,
} from "../helpers";

describe("TunerAction", () => {
  it.each([
    ["band_fm", "/v1/tuner/setBand?band=fm"],
    ["band_dab", "/v1/tuner/setBand?band=dab"],
    ["preset_next", "/v1/tuner/switchPreset?dir=next"],
    ["preset_previous", "/v1/tuner/switchPreset?dir=previous"],
    ["dab_service_next", "/v1/tuner/setDabService?dir=next"],
    ["dab_service_previous", "/v1/tuner/setDabService?dir=previous"],
  ])("%s", async (command, expected) => {
    const device = mockDevice();

    const key = await press(new TunerAction(), { command });

    expect(device.paths()).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["tune_up", "fm", "/v1/tuner/setFreq?band=fm&tuning=up"],
    ["seek_down", "am", "/v1/tuner/setFreq?band=am&tuning=auto_down"],
  ])("%s tunes in the current band (%s)", async (command, band, expected) => {
    const device = mockDevice({ "/v1/tuner/getPlayInfo": { response_code: 0, band } });

    await press(new TunerAction(), { command });

    expect(device.paths()).toEqual(["/v1/tuner/getPlayInfo", expected]);
  });

  const FEATURES = {
    "/v1/system/getFeatures": {
      response_code: 0,
      tuner: {
        func_list: ["am", "fm"],
        range_step: [
          { id: "am", min: 531, max: 1611, step: 9 },
          { id: "fm", min: 76000, max: 94900, step: 100 },
        ],
        preset: { type: "common", num: 40 },
      },
    },
  };

  it.each([
    ["direct_fm", "82.5", "/v1/tuner/setFreq?band=fm&tuning=direct&num=82500"],
    ["direct_fm", "76", "/v1/tuner/setFreq?band=fm&tuning=direct&num=76000"],
    ["direct_am", "594", "/v1/tuner/setFreq?band=am&tuning=direct&num=594"],
  ])("%s tunes to %s", async (command, frequency, expected) => {
    const device = mockDevice(FEATURES);

    const key = await press(new TunerAction(), { command, frequency });

    expect(device.paths()).toEqual(["/v1/system/getFeatures", expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["direct_fm", undefined],
    ["direct_fm", "abc"],
    ["direct_fm", "95.0"],
    ["direct_fm", "82.55"],
    ["direct_am", "530"],
    ["direct_am", "595"],
  ])("%s alerts without tuning to %s", async (command, frequency) => {
    const device = mockDevice(FEATURES);

    const key = await press(new TunerAction(), { command, frequency });

    expect(device.paths()).not.toContainEqual(expect.stringContaining("setFreq"));
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it.each([
    ["direct_fm", "95.0", "FM frequency must be 76 to 94.9 MHz in 0.1 MHz steps"],
    ["direct_am", "530", "AM frequency must be 531 to 1611 kHz in 9 kHz steps"],
  ])("%s logs the range it accepts for %s", async (command, frequency, message) => {
    mockDevice(FEATURES);

    await press(new TunerAction(), { command, frequency });

    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "tuner command failed",
      expect.objectContaining({ message }),
    );
  });

  it("alerts instead of tuning in DAB", async () => {
    const device = mockDevice({ "/v1/tuner/getPlayInfo": { response_code: 0, band: "dab" } });

    const key = await press(new TunerAction(), { command: "tune_up" });

    expect(device.paths()).toEqual(["/v1/tuner/getPlayInfo"]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("alerts when the device cannot be reached", async () => {
    deviceOffline();

    const key = await press(new TunerAction(), { command: "seek_up" });

    expect(key.action.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("tuner command failed", expect.anything());
  });

  const commandValues = async () =>
    (await askItems(new TunerAction(), "getTunerCommands"))?.map(
      (item) => (item as { value: string }).value,
    );

  it("lists only the commands for the bands the tuner has", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    const values = await commandValues();

    expect(values).toEqual(expect.arrayContaining(["band_am", "direct_fm", "seek_up"]));
    expect(values?.filter((value) => value.includes("dab"))).toEqual([]);
  });

  it("leaves out AM for a tuner with FM and DAB", async () => {
    mockDevice({
      "/v1/system/getFeatures": features({
        tuner: { func_list: ["fm", "rds", "dab"], preset: { type: "separate", num: 40 } },
      }),
    });

    const values = await commandValues();

    expect(values).toEqual(expect.arrayContaining(["band_dab", "dab_service_next", "direct_fm"]));
    expect(values).not.toContain("band_am");
    expect(values).not.toContain("direct_am");
  });

  it("lists every command when the device cannot be asked", async () => {
    deviceOffline();

    expect(await commandValues()).toHaveLength(13);
  });

  it("says so when the device has no tuner", async () => {
    mockDevice({ "/v1/system/getFeatures": features({ tuner: undefined }) });

    expect(await askItems(new TunerAction(), "getTunerCommands")).toEqual([NOT_AVAILABLE]);
  });

  it.each([
    [{ band: "fm", fm: { preset: 1, freq: 87500, tuned: true } }, "Preset +\nFM 87.50"],
    [{ band: "am", am: { preset: 0, freq: 594, tuned: true } }, "Preset +\nAM 594"],
    [{ band: "dab", dab: { service_label: "BBC R3" } }, "Preset +\nBBC R3"],
    [{ band: "dab", dab: undefined }, "Preset +\nDAB"],
    [{ band: "fm", fm: undefined }, "Preset +\nFM"],
    [{ band: undefined }, "Preset +\n-"],
  ] as const)("shows the station %j", (tunerState, expected) => {
    updateState("tuner", tunerState);
    const key = fakeKey({}, `tuner-${expected}`);

    new TunerAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });

  it.each([
    [{ command: "direct_fm", frequency: "82.5" }, "FM 82.50\nFM 79.20"],
    [{ command: "direct_am", frequency: "594" }, "AM 594\nFM 79.20"],
    [{ command: "direct_fm" }, "FM Direct\nFM 79.20"],
  ])("shows the Direct frequency %j", (settings, expected) => {
    updateState("tuner", { band: "fm", fm: { preset: 1, freq: 79200, tuned: true } });
    const key = fakeKey(settings, `tuner-direct-${expected}`);

    new TunerAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });
});
