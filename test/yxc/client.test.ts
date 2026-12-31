import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import {
  getInputIds,
  getPresetNumbers,
  getSceneNumbers,
  getSoundProgramIds,
  getSourceIds,
  getSpeakerPatternNumbers,
  getSystemFuncIds,
  getSystemRange,
  getTunerPresetBands,
  getZoneFeatures,
  getZoneIds,
  getZoneRange,
  valuesInRange,
  yxcGet,
} from "../../src/yxc/client";
import { deviceOffline, features, flush, mockDevice } from "../helpers";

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
    getGlobalSettings.mockResolvedValueOnce({ ipAddress: "192.0.2.9", port: "8080" });
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));

    await yxcGet("/v1/system/getDeviceInfo");

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://192.0.2.9:8080/YamahaExtendedControl/v1/system/getDeviceInfo",
      expect.anything(),
    );
  });

  it.each([[undefined], [""]])("uses port 80 when the port is %j", async (port) => {
    getGlobalSettings.mockResolvedValueOnce({ ipAddress: "192.0.2.9", port });
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));

    await yxcGet("/v1/main/getStatus");

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://192.0.2.9/YamahaExtendedControl/v1/main/getStatus",
      expect.anything(),
    );
  });
});

describe("a device that does not answer", () => {
  /** Never answers; fails only when the request is aborted, as the real fetch does. */
  const neverAnswers = () =>
    jest.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener("abort", () => reject(signal.reason as Error));
        }),
    );

  it("fails the request after 5 seconds", async () => {
    const timer = new AbortController();
    const timeout = jest.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
    neverAnswers();

    const request = yxcGet("/v1/main/getStatus");
    const result = expect(request).rejects.toThrow("timed out");
    await flush();
    timer.abort(new DOMException("timed out", "TimeoutError"));

    await result;
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it("does not block getFeatures once the shared request has timed out", async () => {
    const timer = new AbortController();
    jest.spyOn(AbortSignal, "timeout").mockReturnValueOnce(timer.signal);
    neverAnswers();

    const results = Promise.allSettled([getZoneIds(), getSourceIds()]);
    await flush();
    timer.abort(new DOMException("timed out", "TimeoutError"));
    expect((await results).map((result) => result.status)).toEqual(["rejected", "rejected"]);

    mockDevice({ "/v1/system/getFeatures": features() });
    await expect(getZoneIds()).resolves.toEqual(["main", "zone2"]);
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

describe("getFeatures requests", () => {
  const PATH = "/v1/system/getFeatures";

  it("are shared by calls made at the same time, but the answer is not kept", async () => {
    const device = mockDevice({ [PATH]: features() });

    await Promise.all([getZoneIds(), getSourceIds(), getInputIds()]);
    expect(device.paths()).toEqual([PATH]);

    await getZoneIds();
    expect(device.paths()).toEqual([PATH, PATH]);
  });

  it("are not shared between device addresses", async () => {
    getGlobalSettings
      .mockResolvedValueOnce({ ipAddress: "192.0.2.8", port: "80" })
      .mockResolvedValueOnce({ ipAddress: "192.0.2.9", port: "80" });
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      Response.json(
        features({
          system: { zone_num: (url as string).includes("192.0.2.8") ? 1 : 2, input_list: [] },
        }),
      ),
    );

    await expect(Promise.all([getZoneIds(), getZoneIds()])).resolves.toEqual([
      ["main"],
      ["main", "zone2"],
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("fail for every caller, and are sent again by the next call", async () => {
    deviceOffline();
    const results = await Promise.allSettled([getZoneIds(), getSourceIds()]);
    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);

    mockDevice({ [PATH]: features() });
    await expect(getZoneIds()).resolves.toEqual(["main", "zone2"]);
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

describe("system features", () => {
  it("lists system functions, a range and speaker patterns", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    await expect(getSystemFuncIds()).resolves.toContain("speaker_a");
    await expect(getSystemRange("dimmer")).resolves.toEqual({
      id: "dimmer",
      min: -1,
      max: 2,
      step: 1,
    });
    await expect(getSystemRange("volume")).resolves.toBeUndefined();
    await expect(getSpeakerPatternNumbers()).resolves.toEqual([1, 2]);
  });

  it("is empty for a device without system features", async () => {
    mockDevice({ "/v1/system/getFeatures": { response_code: 0 } });

    await expect(getSystemFuncIds()).resolves.toEqual([]);
    await expect(getSystemRange("dimmer")).resolves.toBeUndefined();
    await expect(getSpeakerPatternNumbers()).resolves.toEqual([]);
  });
});

describe("getZoneRange", () => {
  it("finds a zone's range by id", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    await expect(getZoneRange("main", "balance")).resolves.toEqual({
      id: "balance",
      min: -10,
      max: 10,
      step: 1,
    });
    await expect(getZoneRange("main", "dialogue_lift")).resolves.toBeUndefined();
    await expect(getZoneRange("zone4", "balance")).resolves.toBeUndefined();
  });
});

describe("valuesInRange", () => {
  it("lists the values from min to max", () => {
    expect(valuesInRange({ id: "x", min: -1, max: 2, step: 1 })).toEqual([-1, 0, 1, 2]);
  });

  it("does not drift with decimal steps", () => {
    const values = valuesInRange({ id: "x", min: -80.5, max: 16.5, step: 0.5 });

    expect(values).toHaveLength(195);
    expect(values.at(-1)).toBe(16.5);
    expect(values).toContain(-30.5);
  });

  it("returns only min for a step that is not positive", () => {
    expect(valuesInRange({ id: "x", min: 3, max: 9, step: 0 })).toEqual([3]);
  });
});
