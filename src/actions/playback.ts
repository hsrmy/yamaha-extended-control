import { action, KeyDownEvent, KeyUpEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { keyIn, keysOf, toItems, toPascalCase } from "../libs/common";
import { Binder, keyTitle, show } from "../libs/display";
import { Command, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { availableSources, DeviceAction } from "./base";

type PlaybackSource = "netusb" | "cd";

/** The play info fields shown on keys; common to Net/USB and CD. */
type PlayInfo = {
  playback?: string;
  repeat?: string;
  shuffle?: string;
  device_status?: string;
  repeat_available?: readonly string[];
  shuffle_available?: readonly string[];
};

type CommandDef = {
  label: string;
  sources: readonly PlaybackSource[];
  /** Command sent when the key is pressed. */
  press: Command;
  /** Command sent when the key is released, for commands that last while held. */
  release?: Command;
  /** What the key shows, from the source's play info. */
  status: (state: PlayInfo) => string | undefined;
};

const BOTH = ["netusb", "cd"] as const;
const playing = (s: PlayInfo) => s.playback;
const setPlayback = (playback: string): Command => ({ name: "setPlayback", params: { playback } });

// With AirPlay the receiver reports an empty *_available list and always "off",
// even though toggling still reaches the sender (e.g. the iPhone); showing that
// "off" would contradict the sender, so the state is shown as unknown instead.
const repeatOf = (s: PlayInfo) => (s.repeat_available?.length === 0 ? undefined : s.repeat);
const shuffleOf = (s: PlayInfo) => (s.shuffle_available?.length === 0 ? undefined : s.shuffle);

/** A command that sets the repeat mode (API version 1.19 or later). */
const repeatMode = (mode: string, sources: readonly PlaybackSource[] = BOTH): CommandDef => ({
  label: `Repeat ${toPascalCase(mode)}`,
  sources,
  press: { name: "setRepeat", params: { mode } },
  status: repeatOf,
});

/** A command that sets the shuffle mode (API version 1.19 or later). */
const shuffleMode = (mode: string, sources: readonly PlaybackSource[] = BOTH): CommandDef => ({
  label: `Shuffle ${toPascalCase(mode)}`,
  sources,
  press: { name: "setShuffle", params: { mode } },
  status: shuffleOf,
});

const COMMANDS = {
  play: { label: "Play", sources: BOTH, press: setPlayback("play"), status: playing },
  pause: { label: "Pause", sources: BOTH, press: setPlayback("pause"), status: playing },
  play_pause: {
    label: "Play/Pause",
    sources: ["netusb"],
    press: setPlayback("play_pause"),
    status: playing,
  },
  stop: { label: "Stop", sources: BOTH, press: setPlayback("stop"), status: playing },
  previous: {
    label: "Previous",
    sources: BOTH,
    press: setPlayback("previous"),
    status: playing,
  },
  next: { label: "Next", sources: BOTH, press: setPlayback("next"), status: playing },
  fast_reverse: {
    label: "Rewind",
    sources: BOTH,
    press: setPlayback("fast_reverse_start"),
    release: setPlayback("fast_reverse_end"),
    status: playing,
  },
  fast_forward: {
    label: "Fast Fwd",
    sources: BOTH,
    press: setPlayback("fast_forward_start"),
    release: setPlayback("fast_forward_end"),
    status: playing,
  },
  repeat: {
    label: "Repeat",
    sources: BOTH,
    press: { name: "toggleRepeat" },
    status: repeatOf,
  },
  shuffle: {
    label: "Shuffle",
    sources: BOTH,
    press: { name: "toggleShuffle" },
    status: shuffleOf,
  },
  tray: {
    label: "Tray",
    sources: ["cd"],
    press: { name: "toggleTray" },
    status: (s) => s.device_status,
  },
  repeat_off: repeatMode("off"),
  repeat_one: repeatMode("one"),
  repeat_all: repeatMode("all"),
  repeat_folder: repeatMode("folder", ["cd"]),
  shuffle_off: shuffleMode("off"),
  shuffle_on: shuffleMode("on"),
  shuffle_songs: shuffleMode("songs", ["netusb"]),
  shuffle_albums: shuffleMode("albums", ["netusb"]),
  shuffle_folder: shuffleMode("folder", ["cd"]),
} satisfies Record<string, CommandDef>;

type CommandId = keyof typeof COMMANDS;

type PlaybackParams = JsonObject & {
  source: PlaybackSource;
  command: CommandId;
};

const SOURCE_LABELS: Record<PlaybackSource, string> = { netusb: "Net/USB", cd: "CD" };
const COMMAND_IDS = keysOf(COMMANDS);

const sourceOf = (settings?: Partial<PlaybackParams>): PlaybackSource =>
  settings?.source ?? "netusb";

const defOf = (id: CommandId): CommandDef => COMMANDS[id];

const appliesTo = (id: CommandId, source: PlaybackSource): boolean =>
  defOf(id).sources.includes(source);

/**
 * The key's command, or undefined if it is not in COMMANDS (e.g. one a later
 * version removed) or does not apply to the chosen source.
 */
const commandOf = (settings?: Partial<PlaybackParams>): CommandDef | undefined => {
  const command = keyIn(COMMANDS, settings?.command ?? "play_pause");
  return command && appliesTo(command, sourceOf(settings)) ? defOf(command) : undefined;
};

/** Feedback that only reports failures, for the first half of a held command. */
const alertOnly = (feedback: CommandFeedback): CommandFeedback => ({
  showOk: () => undefined,
  showAlert: feedback.showAlert,
});

@action({ UUID: "xyz.emradc.yamaha-extended-control.playback" })
export class PlaybackAction extends DeviceAction<PlaybackParams> {
  protected override display(settings: Partial<PlaybackParams>): Binder | undefined {
    const def = commandOf(settings);
    if (!def) return undefined;

    const { label, status } = def;
    return show(sourceOf(settings), (state) => keyTitle(label, status(state)));
  }

  protected override datasources() {
    return {
      getPlaybackSources: async () =>
        toItems(await availableSources(BOTH), (source) => SOURCE_LABELS[source]),
      // Commands differ by source (e.g. the tray is CD only).
      getPlaybackCommands: (settings: Partial<PlaybackParams>) => {
        const source = sourceOf(settings);
        const ids = COMMAND_IDS.filter((id) => appliesTo(id, source));
        return toItems(ids, (id) => COMMANDS[id].label);
      },
    };
  }

  protected override dependentDatasources() {
    return { getPlaybackCommands: ["source"] } as const;
  }

  override async onKeyDown(ev: KeyDownEvent<PlaybackParams>): Promise<void> {
    const def = commandOf(ev.payload.settings);
    // A held command reports OK when it is released.
    const feedback = def?.release ? alertOnly(ev.action) : ev.action;
    await sendYxcCommand(feedback, sourceOf(ev.payload.settings), def?.press);
  }

  override async onKeyUp(ev: KeyUpEvent<PlaybackParams>): Promise<void> {
    const release = commandOf(ev.payload.settings)?.release;
    if (!release) return;

    await sendYxcCommand(ev.action, sourceOf(ev.payload.settings), release);
  }
}
