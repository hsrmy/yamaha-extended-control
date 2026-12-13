import streamDeck from "@elgato/streamdeck";

import { getState, onStateChange, Topic, TopicState, ZoneState } from "../yxc/state";

/** Builds a key title from a zone's state. */
export type Render = (state: ZoneState) => string;

/** The part of a key action that status display needs. */
export type TitleTarget = {
  setTitle: (title: string) => Promise<void>;
};

/** Shows some state on the key `id`; see {@link show}. */
export type Binder = (id: string, target: TitleTarget) => void;

type Binding = {
  topic: Topic;
  draw: () => void;
};

const bindings = new Map<string, Binding>();

/**
 * Describes a key title built from the state of `topic` (a zone or a
 * playback source). The returned binder shows it on a key and keeps it
 * updated; binding the same key again replaces the previous binding.
 */
export const show =
  <K extends Topic>(topic: K, render: (state: TopicState[K]) => string): Binder =>
  (id, target) => {
    const draw = (): void => {
      target
        .setTitle(render(getState(topic)))
        .catch((error) => streamDeck.logger.error("setTitle failed", error));
    };
    bindings.set(id, { topic, draw });
    draw();
  };

export const unbindDisplay = (id: string): void => {
  bindings.delete(id);
};

/** Redraws the keys that show the state of `changed`. */
const redraw = (changed: Topic): void => {
  for (const binding of bindings.values()) {
    if (binding.topic === changed) binding.draw();
  }
};

onStateChange(redraw);

/** Formats an on/off state, or "-" when it is not known yet. */
export const onOff = (value: boolean | undefined): string =>
  value === undefined ? "-" : value ? "ON" : "OFF";
