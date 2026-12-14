import { describe, expect, it } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { TunerAction } from "../../src/actions/tuner";
import { updateState } from "../../src/yxc/state";
import { askItems, deviceOffline, fakeKey, lastTitle, mockDevice, press } from "../helpers";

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

  it("lists the commands", async () => {
    const items = await askItems(new TunerAction(), "getTunerCommands");

    expect(items).toHaveLength(11);
    expect(items).toContainEqual({ label: "Seek +", value: "seek_up" });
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
});
