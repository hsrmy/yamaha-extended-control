import { afterEach, describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { UNREACHABLE } from "../../src/actions/base";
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

  it("says so, and logs, when the list cannot be loaded", async () => {
    deviceOffline();

    await askPI(new SetVolumeAction(), fakeKey({}), { event: "getZones" });

    expect(sentToPI()).toEqual({ event: "getZones", items: [UNREACHABLE] });
    expect(streamDeck.logger.error).toHaveBeenCalledWith("getZones failed", expect.any(TypeError));
  });

  it("does not replace a newer list with the late failure of an earlier request", async () => {
    let failFirst = (_error: Error): void => undefined;
    const first = new Promise<Response>((_resolve, reject) => {
      failFirst = reject;
    });
    jest.spyOn(globalThis, "fetch").mockReturnValue(first);
    jest
      .mocked(streamDeck.settings.getGlobalSettings)
      .mockResolvedValueOnce({ ipAddress: "192.0.2.99", port: "80" });
    const action = new SetVolumeAction();
    const early = askPI(action, fakeKey({}), { event: "getZones" });
    await flush();

    mockDevice({ "/v1/system/getFeatures": features() });
    await askPI(action, fakeKey({}), { event: "getZones" });
    failFirst(new TypeError("fetch failed"));
    await early;

    expect(sendToPI).toHaveBeenCalledTimes(1);
    expect(sentToPI()).not.toEqual({ event: "getZones", items: [UNREACHABLE] });
  });
});

describe("DeviceAction.resendItems", () => {
  const setOpen = (id: string | undefined): void => {
    (streamDeck.ui as { action?: { id: string } }).action = id === undefined ? undefined : { id };
  };
  afterEach(() => setOpen(undefined));

  it("sends every list of the key whose settings are open", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new SetVolumeAction();
    appear(action, fakeKey({ zone: "main" }, "open-1"));
    setOpen("open-1");

    await action.resendItems();

    expect(
      sendToPI.mock.calls.map(([payload]) => (payload as { event: string }).event).sort(),
    ).toEqual(["getVolumeActions", "getVolumeSteps", "getZones"]);
  });

  it.each([
    ["another action's settings are", "other"],
    ["no settings are", undefined],
  ])("sends nothing when %s open", async (_name, id) => {
    const action = new SetVolumeAction();
    appear(action, fakeKey({ zone: "main" }, "open-2"));
    setOpen(id);

    await action.resendItems();

    expect(sendToPI).not.toHaveBeenCalled();
  });
});
