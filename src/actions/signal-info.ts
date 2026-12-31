import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { SignalAudio, ZoneId } from "../types/yxc";
import { keyTitle, Render } from "../libs/display";
import { alertOnError } from "../yxc/command";
import { refreshSignal } from "../yxc/refresh";
import { ZoneAction, zoneOf } from "./base";

type SignalInfoParams = {
  zone: ZoneId;
};

/**
 * What the device reports when there is no digital signal: empty for inputs
 * that never carry one (analog, AirPlay, …), "---" for an HDMI input with
 * nothing playing.
 */
const NO_SIGNAL = new Set(["", "---"]);

/** About as many characters as fit across a key at the default title size. */
const LINE_CHARS = 10;

/** Common short names for formats too long for a key. */
const SHORT_FORMATS: Partial<Record<string, string>> = {
  "Dolby Digital": "DD",
  "Dolby Digital Plus": "DD+",
  "Dolby TrueHD": "TrueHD",
  "DTS-HD Master Audio": "DTS-HD MA",
  "DTS-HD High Resolution Audio": "DTS-HD HR",
};

/** Breaks `text` between words into lines of at most LINE_CHARS, where the words allow. */
const wrap = (text: string): string =>
  text
    .split(" ")
    .reduce<string[]>((lines, word) => {
      const last = lines.at(-1);
      if (last !== undefined && last.length + 1 + word.length <= LINE_CHARS) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else {
        lines.push(word);
      }
      return lines;
    }, [])
    .join("\n");

const known = (value: string | undefined): string | undefined =>
  value === undefined || NO_SIGNAL.has(value) ? undefined : value;

/**
 * The key title: the signal format over its sampling frequency, e.g. "DD+" /
 * "48 kHz", or "Signal" / "-" when there is no digital signal.
 */
export const signalTitle = (signal: SignalAudio | undefined): string => {
  const format = known(signal?.format);
  if (!format) return keyTitle("Signal", undefined);
  return keyTitle(wrap(SHORT_FORMATS[format] ?? format), known(signal?.fs));
};

/** Shows the format of the audio signal coming into a zone's input. */
@action({ UUID: "xyz.emradc.yamaha-extended-control.signal-info" })
export class SignalInfoAction extends ZoneAction<SignalInfoParams> {
  protected override render(): Render {
    return (state) => signalTitle(state.signal);
  }

  /** Reads the signal again, e.g. when the device has not reported a change. */
  override async onKeyDown(ev: KeyDownEvent<SignalInfoParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    await alertOnError(ev.action, "signal info failed", async () => {
      await refreshSignal(zone);
      await ev.action.showOk();
    });
  }
}
