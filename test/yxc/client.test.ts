import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import {
  getInputIds,
  getPresetNumbers,
  getSceneNumbers,
  getSoundProgramIds,
  getSourceIds,
  getTunerPresetBands,
  getZoneFeatures,
  getZoneIds,
  yxcGet,
} from "../../src/yxc/client";
import { features, mockDevice } from "../helpers";

const getGlobalSettings = jest.mocked(streamDeck.settings.getGlobalSettings);

describe("yxcGet", () => {
  it("requests the device with the event subscription headers", async () => {
    const device = mockDevice({ "/v1/main/getStatus": { response_code: 0, power: "on" } });

    const body = await yxcGet("/v1/main/getStatus");

    expect(body).toEqual({ response_code: 0, power: "on" });
    expect(device.requests).toEqual([
      {
        path: "/v1/main/getStatus",
        headers: { "X-AppName": "MusicCast/1.0(StreamDeck)", "X-AppPort": "41100" },
      },
    ]);
  });

  it("includes the port in the URL unless it is 80", async () => {
    getGlobalSettings.mockResolvedValueOnce({ ipAddress: "192.0.2.9", port: 8080 });
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));

    await yxcGet("/v1/system/getDeviceInfo");

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://192.0.2.9:8080/YamahaExtendedControl/v1/system/getDeviceInfo",
      expect.anything(),
    );
  });
});

describe("features", () => {
  it("lists main plus zone2 … zone_num", async () => {
    mockDevice({ "/v1/system/getFeatures": features({ system: { zone_num: 3, input_list: [] } }) });
    await expect(getZoneIds()).resolves.toEqual(["main", "zone2", "zone3"]);
  });

  it("lists only main when zone_num is missing", async () => {
    mockDevice({ "/v1/system/getFeatures": { response_code: 0 } });
    await expect(getZoneIds()).resolves.toEqual(["main"]);
  });

  it("lists input ids", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    await expect(getInputIds()).resolves.toEqual(["hdmi1", "net_radio", "cd"]);
  });

  it("finds a zone's features and its scene numbers", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    await expect(getZoneFeatures("zone2")).resolves.toMatchObject({ id: "zone2" });
    await expect(getZoneFeatures("zone4")).resolves.toBeUndefined();
    await expect(getSceneNumbers("main")).resolves.toEqual([1, 2, 3, 4]);
    await expect(getSceneNumbers("zone2")).resolves.toEqual([]);
  });

  it("lists the playback sources the device has", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    await expect(getSourceIds()).resolves.toEqual(["netusb", "tuner", "cd"]);
  });

  it("lists no sources for a device without tuner, Net/USB or CD", async () => {
    mockDevice({
      "/v1/system/getFeatures": features({
        tuner: undefined,
        netusb: undefined,
        system: { zone_num: 1, input_list: [{ id: "hdmi1" }] },
      }),
    });
    await expect(getSourceIds()).resolves.toEqual([]);
  });

  it("lists preset numbers per source", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    await expect(getPresetNumbers("tuner")).resolves.toHaveLength(30);
    await expect(getPresetNumbers("netusb")).resolves.toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1),
    );
  });

  it("uses the tuner's own bands when presets are kept per band", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    await expect(getTunerPresetBands()).resolves.toEqual(["am", "fm"]);
  });

  it("uses the common band when presets are shared", async () => {
    mockDevice({
      "/v1/system/getFeatures": features({
        tuner: { func_list: ["am", "fm", "dab"], preset: { type: "common", num: 40 } },
      }),
    });
    await expect(getTunerPresetBands()).resolves.toEqual(["common"]);
  });

  it("has no tuner bands without a tuner", async () => {
    mockDevice({ "/v1/system/getFeatures": features({ tuner: undefined }) });
    await expect(getTunerPresetBands()).resolves.toEqual([]);
  });

  it("fails and logs when the device rejects getFeatures", async () => {
    mockDevice({ "/v1/system/getFeatures": { response_code: 3 } });

    await expect(getZoneIds()).rejects.toThrow("response_code 3");
    expect(streamDeck.logger.error).toHaveBeenCalled();
  });
});

describe("getSoundProgramIds", () => {
  it("lists the zone's sound programs", async () => {
    const device = mockDevice({
      "/v1/zone2/getSoundProgramList": {
        response_code: 0,
        sound_program_list: ["straight", "2ch_stereo"],
      },
    });

    await expect(getSoundProgramIds("zone2")).resolves.toEqual(["straight", "2ch_stereo"]);
    expect(device.paths()).toEqual(["/v1/zone2/getSoundProgramList"]);
  });

  it("is empty when the device rejects the request", async () => {
    mockDevice({ "/v1/main/getSoundProgramList": { response_code: 4 } });
    await expect(getSoundProgramIds("main")).resolves.toEqual([]);
  });
});
