import { describe, expect, it, jest } from "@jest/globals";

import { switchCommand } from "../../src/actions/switch";

describe("switchCommand", () => {
  it.each([
    ["on", true],
    ["off", false],
  ] as const)("%s sets enable=%s without reading the current value", async (mode, enable) => {
    const read = jest.fn(async () => true);

    await expect(switchCommand("setDirect", mode, read)).resolves.toEqual({
      name: "setDirect",
      params: { enable },
    });
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    [true, false],
    [false, true],
  ])("toggle turns %s into %s", async (current, enable) => {
    await expect(switchCommand("setSpeakerA", "toggle", async () => current)).resolves.toEqual({
      name: "setSpeakerA",
      params: { enable },
    });
  });

  it("throws when a toggle cannot read the current value", async () => {
    await expect(switchCommand("setEnhancer", "toggle", async () => undefined)).rejects.toThrow(
      "setEnhancer",
    );
  });
});
