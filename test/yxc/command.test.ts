import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { sendYxcCommand } from "../../src/yxc/command";
import { deviceOffline, mockDevice } from "../helpers";

const feedback = () => ({ showOk: jest.fn(), showAlert: jest.fn() });

describe("sendYxcCommand", () => {
  it("sends the command to the target and shows OK on success", async () => {
    const device = mockDevice();
    const key = feedback();

    await sendYxcCommand(key, "setPower", "zone2", "setPower?power=on");

    expect(device.paths()).toEqual(["/v1/zone2/setPower?power=on"]);
    expect(key.showOk).toHaveBeenCalled();
    expect(key.showAlert).not.toHaveBeenCalled();
  });

  it("can target a playback source", async () => {
    const device = mockDevice();
    await sendYxcCommand(feedback(), "toggleTray", "cd", "toggleTray");
    expect(device.paths()).toEqual(["/v1/cd/toggleTray"]);
  });

  it("shows an alert and logs when the device returns an error code", async () => {
    mockDevice({ "/v1/main/setInput": { response_code: 4 } });
    const key = feedback();

    await sendYxcCommand(key, "setInput", "main", "setInput?input=bad", { input: "bad" });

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

    await sendYxcCommand(key, "setMute", "main", "setMute?enable=true");

    expect(key.showAlert).toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("setMute error:", expect.any(TypeError));
  });
});
