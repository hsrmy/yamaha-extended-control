import { action, KeyDownEvent, KeyUpEvent } from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";

import { toItems } from "../libs/common";
import { Binder, show } from "../libs/display";
import { CommandFeedback, sendYxcCommand } from "../yxc/command";
import { DeviceAction } from "./base";

type PlaybackSource = "netusb" | "cd";

/** The play info fields shown on keys; common to Net/USB and CD. */
type PlayInfo = {
  playback?: string;
  repeat?: string;
  shuffle?: string;
  device_status?: string;
};

type CommandDef = {
  label: string;
  sources: readonly PlaybackSource[];
  /** Query sent when the key is pressed. */
  press: string;
  /** Query sent when the key is released, for commands that last while held. */
  release?: string;
  /** What the key shows, from the source's play info. */
  status: (state: PlayInfo) => string | undefined;
};

const BOTH = ["netusb", "cd"] as const;
const playing = (s: PlayInfo) => s.playback;

const COMMANDS = {
  play: { label: "Play", sources: BOTH, press: "setPlayback?playback=play", status: playing },
  pause: { label: "Pause", sources: BOTH, press: "setPlayback?playback=pause", status: playing },
  play_pause: {
    label: "Play/Pause",
    sources: ["netusb"],
    press: "setPlayback?playback=play_pause",
    status: playing,
  },
  stop: { label: "Stop", sources: BOTH, press: "setPlayback?playback=stop", status: playing },
  previous: {
    label: "Previous",
    sources: BOTH,
    press: "setPlayback?playback=previous",
    status: playing,
  },
  next: { label: "Next", sources: BOTH, press: "setPlayback?playback=next", status: playing },
  fast_reverse: {
    label: "Rewind",
    sources: BOTH,
    press: "setPlayback?playback=fast_reverse_start",
    release: "setPlayback?playback=fast_reverse_end",
    status: playing,
  },
  fast_forward: {
    label: "Fast Fwd",
    sources: BOTH,
    press: "setPlayback?playback=fast_forward_start",
    release: "setPlayback?playback=fast_forward_end",
    status: playing,
  },
  repeat: { label: "Repeat", sources: BOTH, press: "toggleRepeat", status: (s) => s.repeat },
  shuffle: { label: "Shuffle", sources: BOTH, press: "toggleShuffle", status: (s) => s.shuffle },
  tray: { label: "Tray", sources: ["cd"], press: "toggleTray", status: (s) => s.device_status },
} satisfies Record<string, CommandDef>;

type CommandId = keyof typeof COMMANDS;

type PlaybackParams = JsonObject & {
  source: PlaybackSource;
  command: CommandId;
};

const SOURCE_LABELS: Record<PlaybackSource, string> = { netusb: "Net/USB", cd: "CD" };
const COMMAND_IDS = Object.keys(COMMANDS) as CommandId[];

const sourceOf = (settings?: Partial<PlaybackParams>): PlaybackSource =>
  settings?.source ?? "netusb";

/** The key's command, or undefined if it does not apply to the chosen source. */
const commandOf = (settings?: Partial<PlaybackParams>): CommandId | undefined => {
  const command = settings?.command ?? "play_pause";
  const sources: readonly PlaybackSource[] = COMMANDS[command].sources;
  return sources.includes(sourceOf(settings)) ? command : undefined;
};

const send = (feedback: CommandFeedback, source: PlaybackSource, query: string): Promise<void> =>
  sendYxcCommand(feedback, query.split("?")[0], source, query, { query });

/** Feedback that only reports failures, for the first half of a held command. */
const alertOnly = (feedback: CommandFeedback): CommandFeedback => ({
  showOk: () => undefined,
  showAlert: feedback.showAlert,
});

@action({ UUID: "xyz.emradc.yamaha-extended-control.playback" })
export class PlaybackAction extends DeviceAction<PlaybackParams> {
  protected override display(settings: Partial<PlaybackParams>): Binder | undefined {
    const command = commandOf(settings);
    if (!command) return undefined;

    const { label, status } = COMMANDS[command] as CommandDef;
    return show(sourceOf(settings), (state) => `${label}\n${status(state) ?? "-"}`);
  }

  protected override datasources() {
    return {
      getPlaybackSources: () => toItems(BOTH, (source) => SOURCE_LABELS[source]),
      // Commands differ by source (e.g. the tray is CD only).
      getPlaybackCommands: (settings: Partial<PlaybackParams>) => {
        const source = sourceOf(settings);
        const ids = COMMAND_IDS.filter((id) =>
          (COMMANDS[id].sources as readonly PlaybackSource[]).includes(source),
        );
        return toItems(ids, (id) => COMMANDS[id].label);
      },
    };
  }

  override async onKeyDown(ev: KeyDownEvent<PlaybackParams>): Promise<void> {
    const command = commandOf(ev.payload.settings);
    if (!command) {
      ev.action.showAlert();
      return;
    }

    const def: CommandDef = COMMANDS[command];
    const feedback = def.release ? alertOnly(ev.action) : ev.action;
    await send(feedback, sourceOf(ev.payload.settings), def.press);
  }

  override async onKeyUp(ev: KeyUpEvent<PlaybackParams>): Promise<void> {
    const command = commandOf(ev.payload.settings);
    const release = command ? (COMMANDS[command] as CommandDef).release : undefined;
    if (!release) return;

    await send(ev.action, sourceOf(ev.payload.settings), release);
  }
}
