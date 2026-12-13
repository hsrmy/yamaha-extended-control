import streamDeck from "@elgato/streamdeck";

import { GlobalSettings } from "./types/settings";
import { SetPowerAction } from "./actions/power";
import { SetMuteAction, SetVolumeAction } from "./actions/volume";
import { SetInputAction } from "./actions/input";
import { ZoneFeatureAction } from "./actions/zone-feature";
import { SetSleepAction } from "./actions/sleep";
import { SetSoundProgramAction } from "./actions/sound-program";
import { RecallSceneAction } from "./actions/scene";
import { SoundAdjustAction } from "./actions/sound-adjust";
import { SoundModeAction } from "./actions/sound-mode";
import { PlaybackAction } from "./actions/playback";
import { TunerAction } from "./actions/tuner";
import { RecallPresetAction } from "./actions/preset";
import { startSync } from "./yxc/events";

streamDeck.logger.setLevel("info");

// Fires when the device address is changed in the Property Inspector.
streamDeck.settings.onDidReceiveGlobalSettings((ev) => {
  const { ipAddress, port } = ev.settings as GlobalSettings;
  streamDeck.logger.info(`Received global settings: ${ipAddress}:${port}`);
  // Load the state of the new device; the listener and timer keep running.
  startSync();
});

for (const action of [
  new SetPowerAction(),
  new SetVolumeAction(),
  new SetMuteAction(),
  new SetInputAction(),
  new ZoneFeatureAction(),
  new SetSleepAction(),
  new SetSoundProgramAction(),
  new RecallSceneAction(),
  new SoundAdjustAction(),
  new SoundModeAction(),
  new PlaybackAction(),
  new TunerAction(),
  new RecallPresetAction(),
]) {
  streamDeck.actions.registerAction(action);
}

// Global settings events no longer fire on startup (SDK v3), so start
// syncing with the configured device once connected.
streamDeck
  .connect()
  .then(startSync)
  .catch((error) => streamDeck.logger.error("connect failed", error));
