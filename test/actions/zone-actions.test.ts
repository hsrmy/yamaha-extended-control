import { describe, expect, it, jest } from "@jest/globals";
import streamDeck from "@elgato/streamdeck";

import { SetPowerAction } from "../../src/actions/power";
import { SetMuteAction, SetVolumeAction } from "../../src/actions/volume";
import { SetInputAction } from "../../src/actions/input";
import { SetSleepAction } from "../../src/actions/sleep";
import { SetSoundProgramAction } from "../../src/actions/sound-program";
import { RecallSceneAction } from "../../src/actions/scene";
import { SoundModeAction } from "../../src/actions/sound-mode";
import { updateState } from "../../src/yxc/state";
import { askItems, fakeKey, features, lastState, lastTitle, mockDevice, press } from "../helpers";
import { NOT_AVAILABLE } from "../../src/actions/base";

describe("key presses send the expected request", () => {
  it.each([
    [
      "Power on",
      new SetPowerAction(),
      { zone: "main", action: "on" },
      "/v1/main/setPower?power=on",
    ],
    [
      "Power toggle",
      new SetPowerAction(),
      { zone: "zone2", action: "toggle" },
      "/v1/zone2/setPower?power=toggle",
    ],
    ["Power default", new SetPowerAction(), {}, "/v1/main/setPower?power=on"],
    [
      "Volume down",
      new SetVolumeAction(),
      { zone: "main", action: "down" },
      "/v1/main/setVolume?volume=down",
    ],
    ["Volume default", new SetVolumeAction(), {}, "/v1/main/setVolume?volume=up"],
    [
      "Volume up by a step",
      new SetVolumeAction(),
      { zone: "main", action: "up", step: "5" },
      "/v1/main/setVolume?volume=up&step=5",
    ],
    [
      "Mute off (from PI string)",
      new SetMuteAction(),
      { zone: "main", action: "false" },
      "/v1/main/setMute?enable=false",
    ],
    ["Mute default", new SetMuteAction(), {}, "/v1/main/setMute?enable=true"],
    [
      "Input",
      new SetInputAction(),
      { zone: "zone3", input: "hdmi2" },
      "/v1/zone3/setInput?input=hdmi2",
    ],
    [
      "Input without auto play",
      new SetInputAction(),
      { zone: "main", input: "net_radio", disableAutoPlay: true },
      "/v1/main/setInput?input=net_radio&mode=autoplay_disabled",
    ],
    [
      "Input with auto play unticked",
      new SetInputAction(),
      { zone: "main", input: "net_radio", disableAutoPlay: false },
      "/v1/main/setInput?input=net_radio",
    ],
    ["Sleep", new SetSleepAction(), { zone: "main", sleep: "90" }, "/v1/main/setSleep?sleep=90"],
    ["Sleep default (off)", new SetSleepAction(), {}, "/v1/main/setSleep?sleep=0"],
    [
      "Sound program (encoded)",
      new SetSoundProgramAction(),
      { zone: "main", program: "7ch stereo" },
      "/v1/main/setSoundProgram?program=7ch%20stereo",
    ],
    [
      "Scene",
      new RecallSceneAction(),
      { zone: "zone2", scene: "3" },
      "/v1/zone2/recallScene?num=3",
    ],
    [
      "Tone control mode",
      new SoundModeAction(),
      { zone: "main", target: "tone_control", mode: "bypass" },
      "/v1/main/setToneControl?mode=bypass",
    ],
    [
      "Equalizer mode",
      new SoundModeAction(),
      { zone: "main", target: "equalizer", mode: "preset_flat" },
      "/v1/main/setEqualizer?mode=preset_flat",
    ],
    [
      "Audio select",
      new SoundModeAction(),
      { zone: "main", target: "audio_select", mode: "hdmi" },
      "/v1/main/setAudioSelect?type=hdmi",
    ],
    [
      "Decoder type",
      new SoundModeAction(),
      { zone: "main", target: "surr_decoder_type", mode: "dolby_surround" },
      "/v1/main/setSurroundDecoderType?type=dolby_surround",
    ],
    [
      "Link control",
      new SoundModeAction(),
      { zone: "main", target: "link_control", mode: "stability" },
      "/v1/main/setLinkControl?control=stability",
    ],
    [
      "Link audio delay",
      new SoundModeAction(),
      { zone: "main", target: "link_audio_delay", mode: "lip_sync" },
      "/v1/main/setLinkAudioDelay?delay=lip_sync",
    ],
  ])("%s", async (_name, action, settings, expected) => {
    const device = mockDevice();

    const key = await press(action, settings);

    // Sound mode keys first check the value against the device's features.
    expect(device.paths().filter((path) => !path.endsWith("getFeatures"))).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });
});

describe("sound mode values", () => {
  it("alerts without a request when the value belongs to another target", async () => {
    const device = mockDevice({ "/v1/system/getFeatures": features() });

    const key = await press(new SoundModeAction(), {
      zone: "main",
      target: "surr_decoder_type",
      mode: "manual",
    });

    expect(device.paths()).toEqual(["/v1/system/getFeatures"]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("clears a value left from the previous target when the target changes", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const key = fakeKey({ zone: "main", target: "surr_decoder_type", mode: "manual" });
    const setSettings = jest.fn(async (_settings: object) => undefined);

    await new SoundModeAction().onDidReceiveSettings({
      ...key,
      action: { ...key.action, setSettings },
    } as never);

    expect(setSettings).toHaveBeenCalledWith({ zone: "main", target: "surr_decoder_type" });
  });

  it("sends the values of the new target to the open dropdown", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const send = jest.mocked(streamDeck.ui.sendToPropertyInspector);
    send.mockClear();
    const key = fakeKey({ zone: "main", target: "surr_decoder_type" });

    await new SoundModeAction().onDidReceiveSettings(key as never);

    expect(send.mock.calls.map(([payload]) => payload as unknown)).toContainEqual({
      event: "getSoundModes",
      items: [
        { label: "Toggle", value: "toggle" },
        { label: "DolbySurround", value: "dolby_surround" },
      ],
    });
  });

  it("keeps a value of the target", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const key = fakeKey({ zone: "main", target: "surr_decoder_type", mode: "dolby_surround" });
    const setSettings = jest.fn(async (_settings: object) => undefined);

    await new SoundModeAction().onDidReceiveSettings({
      ...key,
      action: { ...key.action, setSettings },
    } as never);

    expect(setSettings).not.toHaveBeenCalled();
  });

  it("offers only the targets in the zone's func_list", async () => {
    const main = features().zone[0];
    mockDevice({
      "/v1/system/getFeatures": features({
        zone: [{ ...main, func_list: ["tone_control", "surr_decoder_type"] }],
      }),
    });

    const items = await askItems(new SoundModeAction(), "getSoundModeTargets", { zone: "main" });

    expect(items?.map((item) => (item as { value: string }).value)).toEqual([
      "tone_control",
      "surr_decoder_type",
    ]);
  });

  it("offers the MusicCast Link settings and their values when the zone has them", async () => {
    const main = features().zone[0];
    mockDevice({
      "/v1/system/getFeatures": features({
        zone: [
          {
            ...main,
            func_list: ["link_control", "link_audio_delay"],
            link_control_list: ["speed", "standard", "stability"],
            link_audio_delay_list: ["audio_sync", "balanced", "lip_sync"],
          },
        ],
      }),
    });
    const action = new SoundModeAction();

    expect(await askItems(action, "getSoundModeTargets", { zone: "main" })).toEqual([
      { label: "Link Control", value: "link_control" },
      { label: "Audio Delay", value: "link_audio_delay" },
    ]);
    expect(
      await askItems(action, "getSoundModes", { zone: "main", target: "link_audio_delay" }),
    ).toEqual([
      { label: "AudioSync", value: "audio_sync" },
      { label: "Balanced", value: "balanced" },
      { label: "LipSync", value: "lip_sync" },
    ]);
  });
});

describe("mute toggle", () => {
  it.each([
    [true, "false"],
    [false, "true"],
  ])("reads the current mute (%s) from the device and sends %s", async (current, sent) => {
    const device = mockDevice({ "/v1/zone2/getStatus": { response_code: 0, mute: current } });

    const key = await press(new SetMuteAction(), { zone: "zone2", action: "toggle" });

    expect(device.paths()).toEqual(["/v1/zone2/getStatus", `/v1/zone2/setMute?enable=${sent}`]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it("alerts without a request when the device does not report mute", async () => {
    const device = mockDevice({ "/v1/main/getStatus": { response_code: 0 } });

    const key = await press(new SetMuteAction(), { zone: "main", action: "toggle" });

    expect(device.paths()).toEqual(["/v1/main/getStatus"]);
    expect(key.action.showAlert).toHaveBeenCalled();
  });
});

describe("mute and unmute", () => {
  it.each([
    ["true", "true"],
    ["false", "false"],
    [undefined, "true"],
  ])("the choice %s sends enable=%s without reading the device", async (action, sent) => {
    const device = mockDevice();

    const key = await press(new SetMuteAction(), { zone: "main", action });

    expect(device.paths()).toEqual([`/v1/main/setMute?enable=${sent}`]);
    expect(key.action.showOk).toHaveBeenCalled();
  });
});

describe("keys that are not set up yet show an alert without a request", () => {
  it.each([
    ["Sound program", new SetSoundProgramAction(), { zone: "main" }],
    ["Scene", new RecallSceneAction(), { zone: "main" }],
    ["Sound mode", new SoundModeAction(), { zone: "main", target: "equalizer" }],
  ])("%s", async (_name, action, settings) => {
    const device = mockDevice();

    const key = await press(action, settings);

    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });
});

describe("key titles", () => {
  it.each([
    ["Power", new SetPowerAction(), {}, { power: "standby" }, "Power\nstandby"],
    ["Mute", new SetMuteAction(), {}, { mute: true }, "Mute\nON"],
    [
      "Input name",
      new SetInputAction(),
      {},
      { input: "hdmi1", input_text: "Blu-ray" },
      "Input\nBlu-ray",
    ],
    ["Sleep", new SetSleepAction(), {}, { sleep: 60 }, "Sleep\n60 min"],
    ["Sleep off", new SetSleepAction(), {}, { sleep: 0 }, "Sleep\nOff"],
    [
      "Sound program",
      new SetSoundProgramAction(),
      {},
      { sound_program: "straight" },
      "Sound\nstraight",
    ],
    [
      "Equalizer mode",
      new SoundModeAction(),
      { target: "equalizer" },
      { equalizer: { mode: "auto" } },
      "Equalizer\nauto",
    ],
    [
      "Audio select",
      new SoundModeAction(),
      { target: "audio_select" },
      { audio_select: "hdmi" },
      "Audio Select\nhdmi",
    ],
    [
      "Decoder type",
      new SoundModeAction(),
      { target: "surr_decoder_type" },
      { surr_decoder_type: "toggle" },
      "Decoder\ntoggle",
    ],
  ] as const)("%s", (_name, action, settings, zoneState, expected) => {
    // A zone of its own per case, so earlier cases do not leak into the title.
    updateState("zone4", { input_text: undefined, ...zoneState });
    const key = fakeKey({ zone: "zone4", ...settings }, `title-${_name}`);

    action.onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
    action.onWillDisappear(key as never);
  });

  it("shows '-' before the state is known", () => {
    const action = new SetPowerAction();
    const key = fakeKey({ zone: "zone3" }, "title-unknown");

    action.onWillAppear(key as never);

    expect(lastTitle(key)).toBe("Power\n-");
  });
});

describe("keys set not to show the device state", () => {
  it("leave the title to the user and keep the on image", () => {
    updateState("zone4", { power: "standby" });
    const action = new SetPowerAction();
    const key = fakeKey({ zone: "zone4", hideState: true }, "hidden-state");

    action.onWillAppear(key as never);
    updateState("zone4", { power: "on" });
    updateState("zone4", { power: "standby" });

    expect(key.action.setTitle.mock.calls).toEqual([[undefined]]);
    expect(key.action.setState.mock.calls).toEqual([[1]]);
    action.onWillDisappear(key as never);
  });

  it("keep the off image when it is chosen, and switch when the choice changes", async () => {
    updateState("zone4", { power: "on" });
    const action = new SetPowerAction();
    const settings = { zone: "zone4", hideState: true, fixedImage: "off" };
    const key = fakeKey(settings, "fixed-off");

    action.onWillAppear(key as never);
    updateState("zone4", { power: "standby" });
    updateState("zone4", { power: "on" });
    expect(key.action.setState.mock.calls).toEqual([[0]]);

    await action.onDidReceiveSettings({
      ...key,
      payload: { settings: { ...settings, fixedImage: "on" } },
    } as never);
    expect(lastState(key)).toBe(1);
    action.onWillDisappear(key as never);
  });

  it("ignore the chosen image while the state is shown", () => {
    updateState("zone4", { power: "on" });
    const action = new SetPowerAction();
    const key = fakeKey({ zone: "zone4", fixedImage: "off" }, "fixed-unused");

    action.onWillAppear(key as never);

    expect(lastState(key)).toBe(1);
    expect(lastTitle(key)).toBe("Power\non");
    action.onWillDisappear(key as never);
  });

  it("do not select an image on actions that have only one", () => {
    const action = new SetVolumeAction();
    const key = fakeKey({ zone: "zone4", hideState: true }, "hidden-one-image");

    action.onWillAppear(key as never);

    expect(key.action.setTitle.mock.calls).toEqual([[undefined]]);
    expect(key.action.setState).not.toHaveBeenCalled();
    action.onWillDisappear(key as never);
  });

  it("stop following the device when the setting is turned on, and follow it again when off", async () => {
    updateState("zone4", { power: "standby" });
    const action = new SetPowerAction();
    const key = fakeKey({ zone: "zone4" }, "switched-hidden");
    const change = (hideState: boolean) =>
      action.onDidReceiveSettings({
        ...key,
        payload: { settings: { zone: "zone4", hideState } },
      } as never);
    action.onWillAppear(key as never);

    await change(true);
    updateState("zone4", { power: "standby" });
    expect(lastState(key)).toBe(1);

    await change(false);
    expect(lastState(key)).toBe(0);
    action.onWillDisappear(key as never);
  });

  it("show the state again when the setting is turned off", async () => {
    updateState("zone4", { power: "on" });
    const action = new SetPowerAction();
    const key = fakeKey({ zone: "zone4", hideState: true }, "shown-again");
    action.onWillAppear(key as never);

    await action.onDidReceiveSettings({
      ...key,
      payload: { settings: { zone: "zone4", hideState: false } },
    } as never);

    expect(lastTitle(key)).toBe("Power\non");
    action.onWillDisappear(key as never);
  });
});

describe("sound program titles", () => {
  it("shows the sound program's name, and follows name changes", () => {
    updateState("zone3", { sound_program: "munich" });
    updateState("names", { sound_program: { munich: "Hall_in_Munich" } });
    const key = fakeKey({ zone: "zone3" });

    new SetSoundProgramAction().onWillAppear(key as never);
    expect(lastTitle(key)).toBe("Sound\nHall_in_Munich");

    updateState("names", { sound_program: { munich: "Munich" } });
    expect(lastTitle(key)).toBe("Sound\nMunich");

    updateState("zone3", { sound_program: "straight" });
    expect(lastTitle(key)).toBe("Sound\nstraight");
  });
});

describe("on / off images", () => {
  it.each([
    ["Power on", new SetPowerAction(), { power: "on" }, 1],
    ["Power standby", new SetPowerAction(), { power: "standby" }, 0],
    ["Muted", new SetMuteAction(), { mute: true }, 1],
    ["Not muted", new SetMuteAction(), { mute: false }, 0],
  ] as const)("%s", (name, action, zoneState, expected) => {
    updateState("zone3", zoneState);
    const key = fakeKey({ zone: "zone3" }, `image-${name}`);

    action.onWillAppear(key as never);
    action.onWillDisappear(key as never);

    expect(lastState(key)).toBe(expected);
  });

  it("does not switch images on keys without an on / off state", () => {
    updateState("zone3", { volume: 20 });
    const key = fakeKey({ zone: "zone3" }, "image-volume");

    new SetVolumeAction().onWillAppear(key as never);

    expect(key.action.setState).not.toHaveBeenCalled();
  });
});

describe("Property Inspector lists", () => {
  it("lists power, volume, mute and sleep choices", async () => {
    expect(await askItems(new SetPowerAction(), "getActions")).toEqual([
      { label: "On", value: "on" },
      { label: "Standby", value: "standby" },
      { label: "Toggle", value: "toggle" },
    ]);
    expect(await askItems(new SetMuteAction(), "getMuteActions")).toEqual([
      { label: "Mute", value: "true" },
      { label: "Unmute", value: "false" },
      { label: "Toggle", value: "toggle" },
    ]);
    expect(await askItems(new SetSleepAction(), "getSleepValues")).toEqual([
      { label: "Off", value: "0" },
      { label: "30 min", value: "30" },
      { label: "60 min", value: "60" },
      { label: "90 min", value: "90" },
      { label: "120 min", value: "120" },
    ]);
  });

  it("lists volume steps for the key's zone, within its volume range", async () => {
    mockDevice({
      "/v1/system/getFeatures": features({
        zone: [
          { id: "main", range_step: [{ id: "volume", min: 0, max: 161, step: 1 }] },
          { id: "zone2", range_step: [{ id: "volume", min: 0, max: 8, step: 2 }] },
        ],
      }),
    });
    const action = new SetVolumeAction();

    expect(await askItems(action, "getVolumeSteps", { zone: "main" })).toEqual([
      { label: "1", value: "1" },
      { label: "2", value: "2" },
      { label: "5", value: "5" },
      { label: "10", value: "10" },
    ]);
    expect(await askItems(action, "getVolumeSteps", { zone: "zone2" })).toEqual([
      { label: "2", value: "2" },
      { label: "4", value: "4" },
    ]);
    expect(await askItems(action, "getVolumeSteps", { zone: "zone3" })).toEqual([NOT_AVAILABLE]);
  });

  it("lists the device's inputs", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    expect(await askItems(new SetInputAction(), "getInputs")).toEqual([
      { label: "Hdmi1", value: "hdmi1" },
      { label: "NetRadio", value: "net_radio" },
      { label: "Cd", value: "cd" },
    ]);
  });

  it("lists sound programs for the key's zone", async () => {
    const device = mockDevice({
      "/v1/zone2/getSoundProgramList": { response_code: 0, sound_program_list: ["straight"] },
    });

    const items = await askItems(new SetSoundProgramAction(), "getSoundPrograms", {
      zone: "zone2",
    });

    expect(items).toEqual([{ label: "Straight", value: "straight" }]);
    expect(device.paths()).toEqual(
      expect.arrayContaining(["/v1/zone2/getSoundProgramList", "/v1/system/getNameText"]),
    );
  });

  it("labels zones, inputs and sound programs with the names set on the device", async () => {
    mockDevice({
      "/v1/system/getFeatures": features(),
      "/v1/system/getNameText": {
        response_code: 0,
        zone_list: [{ id: "main", text: "Living Room" }],
        input_list: [
          { id: "hdmi1", text: "BD Player" },
          { id: "cd", text: "" },
        ],
        sound_program_list: [{ id: "munich", text: "Hall_in_Munich" }],
      },
      "/v1/main/getSoundProgramList": {
        response_code: 0,
        sound_program_list: ["munich", "straight"],
      },
    });

    expect(await askItems(new SetPowerAction(), "getZones")).toEqual([
      { label: "Living Room", value: "main" },
      { label: "Zone2", value: "zone2" },
    ]);
    expect(await askItems(new SetInputAction(), "getInputs")).toEqual([
      { label: "BD Player", value: "hdmi1" },
      { label: "NetRadio", value: "net_radio" },
      { label: "Cd", value: "cd" },
    ]);
    expect(
      await askItems(new SetSoundProgramAction(), "getSoundPrograms", { zone: "main" }),
    ).toEqual([
      { label: "Hall_in_Munich", value: "munich" },
      { label: "Straight", value: "straight" },
    ]);
  });

  it("falls back to ids when the device does not return names", async () => {
    mockDevice({
      "/v1/system/getFeatures": features(),
      "/v1/system/getNameText": { response_code: 3 },
    });
    updateState("names", { zone: {}, input: {}, sound_program: {} });

    expect(await askItems(new SetPowerAction(), "getZones")).toEqual([
      { label: "Main", value: "main" },
      { label: "Zone2", value: "zone2" },
    ]);
  });

  it("lists scenes for the key's zone", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });

    expect(await askItems(new RecallSceneAction(), "getScenes", { zone: "main" })).toEqual([
      { label: "Scene 1", value: "1" },
      { label: "Scene 2", value: "2" },
      { label: "Scene 3", value: "3" },
      { label: "Scene 4", value: "4" },
    ]);
  });

  it("lists the zone's modes, or only manual when the device lists none", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new SoundModeAction();

    expect(
      await askItems(action, "getSoundModes", { zone: "main", target: "tone_control" }),
    ).toEqual([
      { label: "Manual", value: "manual" },
      { label: "Auto", value: "auto" },
      { label: "Bypass", value: "bypass" },
    ]);
    expect(await askItems(action, "getSoundModes", { zone: "main", target: "equalizer" })).toEqual([
      { label: "Manual", value: "manual" },
    ]);
  });

  it("lists audio select types without unavailable, and nothing for a zone without the list", async () => {
    mockDevice({ "/v1/system/getFeatures": features() });
    const action = new SoundModeAction();

    expect(
      await askItems(action, "getSoundModes", { zone: "main", target: "audio_select" }),
    ).toEqual([
      { label: "Auto", value: "auto" },
      { label: "Hdmi", value: "hdmi" },
    ]);
    expect(
      await askItems(action, "getSoundModes", { zone: "zone2", target: "surr_decoder_type" }),
    ).toEqual([NOT_AVAILABLE]);
  });
});
