import { describe, expect, it, jest } from "@jest/globals";

import { switchTarget } from "../../src/actions/switch";

describe("switchTarget", () => {
  it.each([
    ["on", true],
    ["off", false],
  ] as const)("%s sets %s without reading the current value", async (mode, expected) => {
    const read = jest.fn(async () => true);

    await expect(switchTarget(mode, read)).resolves.toBe(expected);
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    [true, false],
    [false, true],
    [undefined, undefined],
  ])("toggle turns %s into %s", async (current, expected) => {
    await expect(switchTarget("toggle", async () => current)).resolves.toBe(expected);
  });
});
