import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { PlaybackAction } from "../../src/actions/playback";
import { RemoteKeyAction } from "../../src/actions/remote";
import { RecallSceneAction } from "../../src/actions/scene";
import { SoundAdjustAction } from "../../src/actions/sound-adjust";
import { SetSoundProgramAction } from "../../src/actions/sound-program";
import { SetVolumeAction } from "../../src/actions/volume";
import { SetActualVolumeAction } from "../../src/actions/volume-set";
import { ZoneFeatureAction } from "../../src/actions/zone-feature";
import { fakeKey, features, mockDevice } from "../helpers";

describe("lists that depend on another setting of the key", () => {
  const zones = [{ zone: "main" }, { zone: "zone2" }];

  it.each([
    ["getSoundPrograms", new SetSoundProgramAction(), zones],
    ["getZoneFeatures", new ZoneFeatureAction(), zones],
    ["getScenes", new RecallSceneAction(), zones],
    ["getVolumeModes", new SetActualVolumeAction(), zones],
    ["getRemoteKeys", new RemoteKeyAction(), zones],
    ["getVolumeSteps", new SetVolumeAction(), zones],
    ["getSoundParameters", new SoundAdjustAction(), zones],
    ["getPlaybackCommands", new PlaybackAction(), [{ source: "netusb" }, { source: "cd" }]],
  ])("sends %s again when it changes, and only then", async (event, action, [before, after]) => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const send = jest.mocked(streamDeck.ui.sendToPropertyInspector);
    const sentAfter = async (settings: object): Promise<string[]> => {
      send.mockClear();
      await action.onDidReceiveSettings(fakeKey(settings, event) as never);
      return send.mock.calls.map(([payload]) => (payload as { event: string }).event);
    };
    action.onWillAppear(fakeKey(before, event) as never);

    expect(await sentAfter(after)).toEqual([event]);
    expect(await sentAfter({ ...after, hideState: true })).toEqual([]);
  });
});
