import { describe, expect, it } from "@jest/globals";

import { PlaybackAction } from "../../src/actions/playback";
import { SoundAdjustAction } from "../../src/actions/sound-adjust";
import { SoundModeAction } from "../../src/actions/sound-mode";
import { SystemSettingAction } from "../../src/actions/system-setting";
import { TunerAction } from "../../src/actions/tuner";
import { ZoneFeatureAction } from "../../src/actions/zone-feature";
import { fakeKey, lastTitle, mockDevice, press } from "../helpers";

// A key keeps its settings when a later version removes one of the choices,
// so a stored value may no longer be in the action's table.
describe("keys whose stored choice is not known are treated as not set up", () => {
  it.each([
    ["Zone Feature", new ZoneFeatureAction(), { zone: "main", feature: "removed", mode: "on" }],
    ["Sound Mode", new SoundModeAction(), { zone: "main", target: "removed", mode: "manual" }],
    ["Sound Adjust", new SoundAdjustAction(), { zone: "main", parameter: "removed" }],
    ["Tuner", new TunerAction(), { command: "removed" }],
    ["Playback", new PlaybackAction(), { source: "netusb", command: "removed" }],
    ["System Setting", new SystemSettingAction(), { setting: "removed", mode: "on" }],
  ])("%s", async (name, action, settings) => {
    const device = mockDevice();
    const key = fakeKey(settings, `unknown-${name}`);

    expect(() => action.onWillAppear(key as never)).not.toThrow();
    expect(lastTitle(key)).toBeUndefined();

    const pressed = await press(action, settings);

    expect(device.requests).toHaveLength(0);
    expect(pressed.action.showAlert).toHaveBeenCalled();
  });
});
