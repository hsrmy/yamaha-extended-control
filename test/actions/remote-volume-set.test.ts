import { describe, expect, it } from "@jest/globals";

import { RemoteKeyAction } from "../../src/actions/remote";
import { SetActualVolumeAction } from "../../src/actions/volume-set";
import { updateState } from "../../src/yxc/state";
import { askItems, fakeKey, features, lastTitle, mockDevice, press } from "../helpers";
import { NOT_AVAILABLE } from "../../src/actions/base";

describe("RemoteKeyAction", () => {
  it.each([
    [{ zone: "main", key: "cursor:up" }, "/v1/main/controlCursor?cursor=up"],
    [{ zone: "zone2", key: "cursor:return" }, "/v1/zone2/controlCursor?cursor=return"],
    [{ zone: "main", key: "menu:top_menu" }, "/v1/main/controlMenu?menu=top_menu"],
  ])("presses %j", async (settings, expected) => {
    const device = mockDevice();

    const key = await press(new RemoteKeyAction(), settings);

    expect(device.paths()).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["no key", {}],
    ["an unknown kind", { key: "power:on" }],
    ["a kind without a key", { key: "cursor:" }],
    ["a built-in property name as the kind", { key: "toString:up" }],
  ])("alerts without a request for %s", async (_name, settings) => {
    const device = mockDevice();

    const key = await press(new RemoteKeyAction(), settings);

    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("lists the zone's cursor and menu keys", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new RemoteKeyAction();

    expect(await askItems(action, "getRemoteKeys", { zone: "main" })).toEqual([
      { label: "Cursor: Up", value: "cursor:up" },
      { label: "Cursor: Down", value: "cursor:down" },
      { label: "Cursor: Select", value: "cursor:select" },
      { label: "Cursor: Return", value: "cursor:return" },
      { label: "Menu: OnScreen", value: "menu:on_screen" },
      { label: "Menu: TopMenu", value: "menu:top_menu" },
    ]);
    expect(await askItems(action, "getRemoteKeys", { zone: "zone2" })).toEqual([NOT_AVAILABLE]);
  });
});

describe("SetActualVolumeAction", () => {
  const device = () => mockDevice({ "/v1/system/getFeatures": features() });
  /** The setActualVolume request, after reading the features. */
  const sent = (d: ReturnType<typeof mockDevice>) =>
    d.paths().filter((path) => path.includes("setActualVolume"));

  it.each([
    [{ zone: "main", mode: "db", value: "-30.5" }, "/v1/main/setActualVolume?mode=db&value=-30.5"],
    [
      { zone: "main", mode: "numeric", value: "50" },
      "/v1/main/setActualVolume?mode=numeric&value=50",
    ],
    [{ zone: "main", value: "16.5" }, "/v1/main/setActualVolume?mode=db&value=16.5"],
  ])("sets %j", async (settings, expected) => {
    const d = device();

    const key = await press(new SetActualVolumeAction(), settings);

    expect(sent(d)).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it.each([
    ["no value", { zone: "main" }],
    ["a value that is not a number", { zone: "main", value: "loud" }],
    ["a value above the range", { zone: "main", value: "17" }],
    ["a value below the range", { zone: "main", value: "-81" }],
    ["a zone without the mode", { zone: "zone2", value: "-20" }],
  ])("alerts without setting for %s", async (_name, settings) => {
    const d = device();

    const key = await press(new SetActualVolumeAction(), settings);

    expect(sent(d)).toEqual([]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("lists the zone's units", async () => {
    device();
    expect(await askItems(new SetActualVolumeAction(), "getVolumeModes", { zone: "main" })).toEqual(
      [
        { label: "dB", value: "db" },
        { label: "Numeric", value: "numeric" },
      ],
    );
  });

  it.each([
    [{ actual_volume: { mode: "db", value: -23.5, unit: "dB" } }, "Volume\n-23.5 dB"],
    [{ actual_volume: { mode: "numeric", value: 57, unit: "" } }, "Volume\n57"],
    [{ actual_volume: undefined }, "Volume\n-"],
  ])("shows %j", (zoneState, expected) => {
    updateState("zone4", zoneState);
    const key = fakeKey({ zone: "zone4" }, `volume-set-${expected}`);

    new SetActualVolumeAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });
});
