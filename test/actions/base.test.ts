import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { SetVolumeAction } from "../../src/actions/volume";
import { updateState } from "../../src/yxc/state";
import { deviceOffline, fakeKey, features, flush, lastTitle, mockDevice } from "../helpers";

const sendToPI = jest.mocked(streamDeck.ui.sendToPropertyInspector);
/** The payload last sent to the Property Inspector. */
const sentToPI = () => sendToPI.mock.calls.at(-1)?.[0];

// Stream Deck event objects are only partly faked, hence the casts.
const appear = (action: SetVolumeAction, key: ReturnType<typeof fakeKey>) =>
  action.onWillAppear(key as never);
const askPI = (action: SetVolumeAction, key: ReturnType<typeof fakeKey>, payload: unknown) =>
  action.onSendToPlugin({ action: key.action, payload } as never);

describe("DeviceAction display", () => {
  it("shows the zone state on appear and follows changes", () => {
    const action = new SetVolumeAction();
    const key = fakeKey({ zone: "zone2", action: "up" }, "base-1");
    updateState("zone2", { volume: 12 });

    appear(action, key);
    expect(lastTitle(key)).toBe("Volume\n12");

    updateState("zone2", { volume: 13 });
    expect(lastTitle(key)).toBe("Volume\n13");
  });

  it("uses the main zone until a zone is chosen", () => {
    const action = new SetVolumeAction();
    const key = fakeKey({}, "base-2");
    updateState("main", { volume: 70 });

    appear(action, key);

    expect(lastTitle(key)).toBe("Volume\n70");
  });

  it("follows the new zone when the settings change", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new SetVolumeAction();
    const key = fakeKey({ zone: "main" }, "base-3");
    appear(action, key);

    const changed = { action: key.action, payload: { settings: { zone: "zone3" } } };
    await action.onDidReceiveSettings(changed as never);
    updateState("zone3", { volume: 5 });

    expect(lastTitle(key)).toBe("Volume\n5");
  });

  it("stops updating the key after it disappears", () => {
    const action = new SetVolumeAction();
    const key = fakeKey({ zone: "main" }, "base-4");
    appear(action, key);

    action.onWillDisappear(key as never);
    key.action.setTitle.mockClear();
    updateState("main", { volume: 1 });

    expect(key.action.setTitle).not.toHaveBeenCalled();
  });

  it("does not set a title on actions that are neither keys nor dials", () => {
    const action = new SetVolumeAction();
    const key = fakeKey({ zone: "main" }, "base-5");
    key.action.isKey = () => false;

    appear(action, key);

    expect(key.action.setTitle).not.toHaveBeenCalled();
  });
});

describe("DeviceAction Property Inspector", () => {
  it("answers getZones with the device's zones", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const key = fakeKey({ zone: "main" });

    await askPI(new SetVolumeAction(), key, { event: "getZones" });

    expect(sentToPI()).toEqual({
      event: "getZones",
      items: [
        { label: "Main", value: "main" },
        { label: "Zone2", value: "zone2" },
      ],
    });
  });

  it("answers the action's own datasources", async () => {
    await askPI(new SetVolumeAction(), fakeKey({}), { event: "getVolumeActions" });

    expect(sentToPI()).toEqual({
      event: "getVolumeActions",
      items: [
        { label: "Up", value: "up" },
        { label: "Down", value: "down" },
      ],
    });
  });

  it("ignores unknown events and messages without an event", async () => {
    const action = new SetVolumeAction();

    await askPI(action, fakeKey({}), { event: "getSomethingElse" });
    await askPI(action, fakeKey({}), "hello");

    expect(sendToPI).not.toHaveBeenCalled();
  });

  it("logs and sends nothing when the list cannot be loaded", async () => {
    deviceOffline();

    await askPI(new SetVolumeAction(), fakeKey({}), { event: "getZones" });
    await flush();

    expect(sendToPI).not.toHaveBeenCalled();
    expect(streamDeck.logger.error).toHaveBeenCalledWith("getZones failed", expect.any(TypeError));
  });
});
