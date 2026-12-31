import streamDeck, { DidReceiveGlobalSettingsEvent } from "@elgato/streamdeck";

import type { GlobalSettings } from "./types/settings";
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
import { SetActualVolumeAction } from "./actions/volume-set";
import { RemoteKeyAction } from "./actions/remote";
import { SystemSettingAction } from "./actions/system-setting";
import { SetDimmerAction } from "./actions/dimmer";
import { SetSpeakerPatternAction } from "./actions/speaker-pattern";
import { SignalInfoAction } from "./actions/signal-info";
import { DEFAULT_PORT } from "./yxc/client";
import { startSync } from "./yxc/events";

streamDeck.logger.setLevel("info");

const actions = [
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
  new SetActualVolumeAction(),
  new RemoteKeyAction(),
  new SystemSettingAction(),
  new SetDimmerAction(),
  new SetSpeakerPatternAction(),
  new SignalInfoAction(),
];

/**
 * Called when the device address is changed in the Property Inspector.
 * Loads the state of the new device, and its choices for the open settings;
 * the listener and timer keep running.
 */
const handleGlobalSettings = (ev: DidReceiveGlobalSettingsEvent<GlobalSettings>): void => {
  const { ipAddress, port } = ev.settings;
  streamDeck.logger.info(`Received global settings: ${ipAddress}:${port || DEFAULT_PORT}`);
  startSync();
  for (const action of actions) void action.resendItems();
};

streamDeck.settings.onDidReceiveGlobalSettings(handleGlobalSettings);

for (const action of actions) streamDeck.actions.registerAction(action);

// Global settings events no longer fire on startup (SDK v3), so start
// syncing with the configured device once connected.
streamDeck
  .connect()
  .then(startSync)
  .catch((error) => streamDeck.logger.error("connect failed", error));
