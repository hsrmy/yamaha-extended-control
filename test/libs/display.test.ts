import { describe, expect, it } from "@jest/globals";

import { keyTitle, onOff, show, unbindDisplay } from "../../src/libs/display";
import { updateState } from "../../src/yxc/state";
import { fakeKey, lastState, lastTitle } from "../helpers";

describe("show", () => {
  it("draws the title right away and again when the topic changes", () => {
    const key = fakeKey({}, "show-1");
    updateState("main", { volume: 30 });

    show("main", (s) => `Vol ${s.volume}`)(key.action.id, key.action);
    expect(lastTitle(key)).toBe("Vol 30");

    updateState("main", { volume: 31 });
    expect(lastTitle(key)).toBe("Vol 31");
  });

  it("ignores changes to other topics", () => {
    const key = fakeKey({}, "show-2");
    show("zone2", (s) => `Mute ${onOff(s.mute)}`)(key.action.id, key.action);
    const drawn = key.action.setTitle.mock.calls.length;

    updateState("main", { mute: true });
    updateState("netusb", { playback: "stop" });

    expect(key.action.setTitle).toHaveBeenCalledTimes(drawn);
  });

  it("replaces the previous binding when a key is bound again", () => {
    const key = fakeKey({}, "show-3");
    show("main", () => "old")(key.action.id, key.action);
    show("netusb", (s) => `new ${s.playback}`)(key.action.id, key.action);
    key.action.setTitle.mockClear();

    updateState("main", { volume: 1 });
    expect(key.action.setTitle).not.toHaveBeenCalled();

    updateState("netusb", { playback: "pause" });
    expect(lastTitle(key)).toBe("new pause");
  });

  it("stops updating after unbindDisplay", () => {
    const key = fakeKey({}, "show-4");
    show("main", (s) => `${s.volume}`)(key.action.id, key.action);
    unbindDisplay(key.action.id);
    key.action.setTitle.mockClear();

    updateState("main", { volume: 99 });

    expect(key.action.setTitle).not.toHaveBeenCalled();
  });
});

describe("show with isOn", () => {
  it("shows the on or off image and follows changes", () => {
    const key = fakeKey({}, "state-1");
    updateState("zone2", { mute: true });

    show(
      "zone2",
      () => "",
      (s) => s.mute,
    )(key.action.id, key.action);
    expect(lastState(key)).toBe(1);

    updateState("zone2", { mute: false });
    expect(lastState(key)).toBe(0);
  });

  it("keeps the current image while the state is unknown", () => {
    const key = fakeKey({}, "state-2");

    show(
      "zone4",
      () => "",
      (s) => s.direct,
    )(key.action.id, key.action);

    expect(key.action.setState).not.toHaveBeenCalled();
  });

  it("sets only the title on targets without states (dials)", () => {
    const key = fakeKey({}, "state-3");
    const { setState: _unused, ...dial } = key.action;
    updateState("main", { mute: true });

    show(
      "main",
      () => "Mute",
      (s) => s.mute,
    )(dial.id, dial);

    expect(lastTitle(key)).toBe("Mute");
    expect(key.action.setState).not.toHaveBeenCalled();
  });
});

describe("keyTitle", () => {
  it.each([
    ["on", "Power\non"],
    [0, "Power\n0"],
    ["", "Power\n"],
    [undefined, "Power\n-"],
  ] as const)("shows %j as %j", (value, expected) => {
    expect(keyTitle("Power", value)).toBe(expected);
  });
});

describe("onOff", () => {
  it.each([
    [true, "ON"],
    [false, "OFF"],
    [undefined, "-"],
  ])("%s -> %s", (value, expected) => {
    expect(onOff(value)).toBe(expected);
  });
});
