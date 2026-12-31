import { describe, expect, it } from "@jest/globals";

import { PlaybackAction } from "../../src/actions/playback";
import { updateState } from "../../src/yxc/state";
import {
  askItems,
  deviceOffline,
  fakeKey,
  features,
  lastTitle,
  mockDevice,
  press,
  release,
} from "../helpers";

describe("PlaybackAction", () => {
  it.each([
    ["netusb", "play_pause", "/v1/netusb/setPlayback?playback=play_pause"],
    ["netusb", "next", "/v1/netusb/setPlayback?playback=next"],
    ["cd", "stop", "/v1/cd/setPlayback?playback=stop"],
    ["cd", "repeat", "/v1/cd/toggleRepeat"],
    ["netusb", "shuffle", "/v1/netusb/toggleShuffle"],
    ["cd", "tray", "/v1/cd/toggleTray"],
    ["netusb", "repeat_one", "/v1/netusb/setRepeat?mode=one"],
    ["cd", "repeat_folder", "/v1/cd/setRepeat?mode=folder"],
    ["netusb", "shuffle_albums", "/v1/netusb/setShuffle?mode=albums"],
    ["cd", "shuffle_off", "/v1/cd/setShuffle?mode=off"],
  ])("%s %s", async (source, command, expected) => {
    const device = mockDevice();

    const key = await press(new PlaybackAction(), { source, command });

    expect(device.paths()).toEqual([expected]);
    expect(key.action.showOk).toHaveBeenCalled();
  });

  it("defaults to Net/USB play/pause", async () => {
    const device = mockDevice();
    await press(new PlaybackAction(), {});
    expect(device.paths()).toEqual(["/v1/netusb/setPlayback?playback=play_pause"]);
  });

  it.each([
    ["cd", "play_pause"],
    ["netusb", "tray"],
    ["netusb", "repeat_folder"],
    ["cd", "shuffle_songs"],
  ])("alerts without a request for a command %s does not have (%s)", async (source, command) => {
    const device = mockDevice();

    const key = await press(new PlaybackAction(), { source, command });

    expect(device.requests).toHaveLength(0);
    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("fast-forwards while the key is held", async () => {
    const device = mockDevice();
    const settings = { source: "cd", command: "fast_forward" };

    const down = await press(new PlaybackAction(), settings);
    const up = await release(new PlaybackAction(), settings);

    expect(device.paths()).toEqual([
      "/v1/cd/setPlayback?playback=fast_forward_start",
      "/v1/cd/setPlayback?playback=fast_forward_end",
    ]);
    // OK is shown once, when the key is released.
    expect(down.action.showOk).not.toHaveBeenCalled();
    expect(up.action.showOk).toHaveBeenCalled();
  });

  it("shows an alert if starting to rewind fails", async () => {
    mockDevice({ "/v1/netusb/setPlayback": { response_code: 3 } });

    const key = await press(new PlaybackAction(), { source: "netusb", command: "fast_reverse" });

    expect(key.action.showAlert).toHaveBeenCalled();
  });

  it("sends nothing on release for commands that are not held", async () => {
    const device = mockDevice();
    await release(new PlaybackAction(), { source: "netusb", command: "next" });
    expect(device.requests).toHaveLength(0);
  });

  it.each([
    [{ source: "cd", command: "play" }, { playback: "pause" }, "Play\npause"],
    [{ source: "cd", command: "repeat" }, { repeat: "all" }, "Repeat\nall"],
    [{ source: "cd", command: "tray" }, { device_status: "open" }, "Tray\nopen"],
    [{ source: "cd", command: "repeat_all" }, { repeat: "all" }, "Repeat All\nall"],
    [
      { source: "cd", command: "repeat" },
      { repeat: "off", repeat_available: [] as never[] },
      "Repeat\n-",
    ],
    [
      { source: "cd", command: "shuffle_on" },
      { shuffle: "off", shuffle_available: [] as never[] },
      "Shuffle On\n-",
    ],
    [
      { source: "cd", command: "shuffle" },
      { shuffle: "on", shuffle_available: ["off", "on"] as ("off" | "on")[] },
      "Shuffle\non",
    ],
  ] as const)("shows %j as the source state", (settings, cdState, expected) => {
    updateState("cd", cdState);
    const key = fakeKey(settings, `playback-${settings.command}`);

    new PlaybackAction().onWillAppear(key as never);

    expect(lastTitle(key)).toBe(expected);
  });

  it("lists CD only when the device has it", async () => {
    const netusb = { label: "Net/USB", value: "netusb" };
    const cd = { label: "CD", value: "cd" };
    const action = new PlaybackAction();

    mockDevice({ "/v1/system/getFeatures": features() });
    expect(await askItems(action, "getPlaybackSources")).toEqual([netusb, cd]);

    const system = { ...features().system, input_list: [{ id: "hdmi1" }] };
    mockDevice({ "/v1/system/getFeatures": features({ system }) });
    expect(await askItems(action, "getPlaybackSources")).toEqual([netusb]);

    deviceOffline();
    expect(await askItems(action, "getPlaybackSources")).toEqual([netusb, cd]);
  });

  it("lists only the commands the chosen source has", async () => {
    const action = new PlaybackAction();

    const cd = await askItems(action, "getPlaybackCommands", { source: "cd" });
    const netusb = await askItems(action, "getPlaybackCommands", { source: "netusb" });

    expect(cd).toContainEqual({ label: "Tray", value: "tray" });
    expect(cd).not.toContainEqual(expect.objectContaining({ value: "play_pause" }));
    expect(netusb).toContainEqual({ label: "Play/Pause", value: "play_pause" });
    expect(netusb).not.toContainEqual(expect.objectContaining({ value: "tray" }));
    expect(cd).toContainEqual({ label: "Repeat Folder", value: "repeat_folder" });
    expect(netusb).toContainEqual({ label: "Shuffle Songs", value: "shuffle_songs" });
    expect(netusb).not.toContainEqual(expect.objectContaining({ value: "shuffle_folder" }));
  });
});
