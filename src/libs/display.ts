import streamDeck from "@elgato/streamdeck";

import { getState, onStateChange, Topic, TopicState, ZoneState } from "../yxc/state";

/** Builds a key title from a zone's state. */
export type Render = (state: ZoneState) => string;

/** Tells whether a state is "on", or undefined when it is not known yet. */
export type IsOn<S> = (state: S) => boolean | undefined;

/** Which of an action's two images is shown: 0 = off, 1 = on. */
export type ImageState = 0 | 1;

/**
 * The part of a key action that status display needs. `setState` switches
 * between the action's two images; keys have it, dials do not.
 */
export type TitleTarget = {
  setTitle: (title: string) => Promise<void>;
  setState?: (state: ImageState) => Promise<void>;
};

/**
 * Shows some state on the key `id`; see {@link show}. With `fixedImage`, the
 * key does not follow the state: its title is left alone, and an action with
 * on / off images keeps that one.
 */
export type Binder = (id: string, target: TitleTarget, fixedImage?: ImageState) => void;

type Binding = {
  topic: Topic;
  draw: () => void;
};

const bindings = new Map<string, Binding>();

const logError =
  (label: string) =>
  (error: unknown): void => {
    streamDeck.logger.error(label, error);
  };

/**
 * Describes a key title built from the state of `topic` (a zone, a
 * playback source or the system). With `isOn`, the key also shows its "on"
 * or "off" image. The returned binder shows it on a key and keeps it
 * updated; binding the same key again replaces the previous binding.
 */
export const show =
  <K extends Topic>(
    topic: K,
    render: (state: TopicState[K]) => string,
    isOn?: IsOn<TopicState[K]>,
  ): Binder =>
  (id, target, fixedImage) => {
    if (fixedImage !== undefined) {
      unbindDisplay(id);
      // Only actions with `isOn` have a second image to select.
      if (isOn) target.setState?.(fixedImage).catch(logError("setState failed"));
      return;
    }

    const draw = (): void => {
      const state = getState(topic);
      target.setTitle(render(state)).catch(logError("setTitle failed"));

      // Keep the current image until the state is known.
      const on = isOn?.(state);
      if (on !== undefined && target.setState) {
        target.setState(on ? 1 : 0).catch(logError("setState failed"));
      }
    };
    bindings.set(id, { topic, draw });
    draw();
  };

export const unbindDisplay = (id: string): void => {
  bindings.delete(id);
};

/**
 * Redraws the keys that show the state of `changed`. Names (e.g. of sound
 * programs) can appear on any key, so a change to them redraws every key.
 */
const redraw = (changed: Topic): void => {
  for (const binding of bindings.values()) {
    if (binding.topic === changed || changed === "names") binding.draw();
  }
};

onStateChange(redraw);

/** A key title: `label` over `value`, or over "-" while the value is not known. */
export const keyTitle = (label: string, value: string | number | undefined): string =>
  `${label}\n${value ?? "-"}`;

/** Formats an on/off state, or "-" when it is not known yet. */
export const onOff = (value: boolean | undefined): string =>
  value === undefined ? "-" : value ? "ON" : "OFF";
