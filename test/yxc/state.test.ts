import { describe, expect, it, jest } from "@jest/globals";

import { getState, onStateChange, updateState } from "../../src/yxc/state";

describe("state", () => {
  it("is empty for a topic that was never updated", () => {
    expect(getState("zone4")).toEqual({});
  });

  it("merges updates into the topic's state", () => {
    updateState("main", { power: "on", volume: 10 });
    updateState("main", { volume: 20 });

    expect(getState("main")).toEqual({ power: "on", volume: 20 });
  });

  it("keeps zones and sources separate", () => {
    updateState("zone2", { mute: true });
    updateState("netusb", { playback: "play" });

    expect(getState("zone2")).toEqual({ mute: true });
    expect(getState("netusb")).toEqual({ playback: "play" });
  });

  it("notifies listeners with the updated topic until they unsubscribe", () => {
    const listener = jest.fn();
    const unsubscribe = onStateChange(listener);

    updateState("tuner", { band: "fm" });
    unsubscribe();
    updateState("tuner", { band: "am" });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith("tuner");
  });
});
