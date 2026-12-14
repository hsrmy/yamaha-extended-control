import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { alertOnError, sendYxcCommand, withParam } from "../../src/yxc/command";
import { deviceOffline, mockDevice } from "../helpers";

const feedback = () => ({ showOk: jest.fn(), showAlert: jest.fn() });

describe("sendYxcCommand", () => {
  it("sends the command to the target and shows OK on success", async () => {
    const device = mockDevice();
    const key = feedback();

    await sendYxcCommand(key, "zone2", { name: "setPower", params: { power: "on" } });

    expect(device.paths()).toEqual(["/v1/zone2/setPower?power=on"]);
    expect(key.showOk).toHaveBeenCalled();
    expect(key.showAlert).not.toHaveBeenCalled();
  });

  it("sends parameters in order and encodes their values", async () => {
    const device = mockDevice();

    await sendYxcCommand(feedback(), "main", {
      name: "setTest",
      params: { text: "a b&c", num: 3, flag: false },
    });

    expect(device.paths()).toEqual(["/v1/main/setTest?text=a%20b%26c&num=3&flag=false"]);
  });

  it("sends a command without parameters to a playback source", async () => {
    const device = mockDevice();
    await sendYxcCommand(feedback(), "cd", { name: "toggleTray" });
    expect(device.paths()).toEqual(["/v1/cd/toggleTray"]);
  });

  it("shows an alert and logs the parameters when the device returns an error code", async () => {
    mockDevice({ "/v1/main/setInput": { response_code: 4 } });
    const key = feedback();

    await sendYxcCommand(key, "main", { name: "setInput", params: { input: "bad" } });

    expect(key.showAlert).toHaveBeenCalled();
    expect(key.showOk).not.toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith(
      "setInput failed",
      expect.objectContaining({ target: "main", input: "bad", response_code: 4 }),
    );
  });

  it("shows an alert when the device cannot be reached", async () => {
    deviceOffline();
    const key = feedback();

    await sendYxcCommand(key, "main", { name: "setMute", params: { enable: true } });

    expect(key.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("setMute error:", expect.any(TypeError));
  });
});

describe("sendYxcCommand without a command", () => {
  it("shows an alert without a request (the key is not set up)", async () => {
    const device = mockDevice();
    const key = feedback();

    await sendYxcCommand(key, "main", undefined);

    expect(device.requests).toHaveLength(0);
    expect(key.showAlert).toHaveBeenCalled();
  });
});

describe("withParam", () => {
  it("builds a command with one parameter", () => {
    expect(withParam("recallScene", "num", "2")).toEqual({
      name: "recallScene",
      params: { num: "2" },
    });
    // "0" is a value, not a missing one.
    expect(withParam("setDimmer", "value", "0")).toEqual({
      name: "setDimmer",
      params: { value: "0" },
    });
  });

  it.each([undefined, ""])("is undefined for %j", (value) => {
    expect(withParam("recallScene", "num", value)).toBeUndefined();
  });
});

describe("alertOnError", () => {
  it("runs the work and leaves the feedback to it", async () => {
    const key = feedback();
    const work = jest.fn(async () => undefined);

    await alertOnError(key, "label", work);

    expect(work).toHaveBeenCalled();
    expect(key.showAlert).not.toHaveBeenCalled();
  });

  it("shows an alert and logs under the label when the work throws", async () => {
    const key = feedback();
    const error = new Error("boom");

    await alertOnError(key, "thing failed", async () => {
      throw error;
    });

    expect(key.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("thing failed", error);
  });
});
