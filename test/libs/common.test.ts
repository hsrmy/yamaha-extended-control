import { describe, expect, it } from "@jest/globals";

import { eventOf, keysOf, toItems, toPascalCase } from "../../src/libs/common";

describe("toPascalCase", () => {
  it.each([
    ["on", "On"],
    ["pure_direct", "PureDirect"],
    ["surround_3d", "Surround3d"],
    ["2ch_stereo", "2chStereo"],
    ["", ""],
  ])("%j -> %j", (input, expected) => {
    expect(toPascalCase(input)).toBe(expected);
  });
});

describe("eventOf", () => {
  it("returns the event name of a Property Inspector message", () => {
    expect(eventOf({ event: "getZones" })).toBe("getZones");
  });

  it.each([
    ["null", null],
    ["a string", "getZones"],
    ["an object without event", { items: [] }],
    ["a non-string event", { event: 1 }],
  ])("returns undefined for %s", (_label, payload) => {
    expect(eventOf(payload)).toBeUndefined();
  });
});

describe("toItems", () => {
  it("labels values in PascalCase by default and stringifies them", () => {
    expect(toItems(["on", "pure_direct"])).toEqual([
      { label: "On", value: "on" },
      { label: "PureDirect", value: "pure_direct" },
    ]);
    expect(toItems([true, false])).toEqual([
      { label: "True", value: "true" },
      { label: "False", value: "false" },
    ]);
  });

  it("uses a custom label", () => {
    expect(toItems([1, 2], (n) => `Scene ${n}`)).toEqual([
      { label: "Scene 1", value: "1" },
      { label: "Scene 2", value: "2" },
    ]);
  });
});

describe("keysOf", () => {
  it("lists the ids of a table in the order they are defined", () => {
    expect(keysOf({ tuner: "Tuner", netusb: "Net/USB" })).toEqual(["tuner", "netusb"]);
  });
});
